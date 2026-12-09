/**
 * Report Narrator — turns the privacy engine's computed facts into warm,
 * blameless prose using the Gemini API.
 *
 * THREE INVARIANTS. Do not relax them.
 *
 *  1. The narrator NEVER decides anything. Scores, rankings, focus areas and
 *     safetyMode are all computed deterministically in privacyEngine.js. This
 *     module receives finished facts and returns wording. If it returns null,
 *     the UI falls back to the hand-written DIMENSION_GUIDANCE strings and the
 *     report is still complete.
 *
 *  2. NOTHING IDENTIFYING LEAVES THE SERVER. buildFacts() is an allow-list:
 *     five rounded scores, dimension keys, a day number and four booleans.
 *     No names, no couple id, no partner attribution, no free-text reflections,
 *     no raw assessment answers. Never widen it. The product's headline claim
 *     is "Zero-Exposure Privacy Architecture" — this function is where that
 *     claim is either true or false.
 *
 *  3. SAFETY COPY IS NEVER GENERATED. When safetyMode is set we return null
 *     immediately and no request is made. Safety wording must stay fixed and
 *     human-reviewed.
 */

import { DIMENSIONS } from './privacyEngine.js';

/** Also printed at startup, so the log cannot disagree with what is called. */
export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const MODEL = (process.env.GEMINI_MODEL || DEFAULT_MODEL).trim();
const TIMEOUT_MS = Number(process.env.NARRATOR_TIMEOUT_MS || 15000);
const ENDPOINT = (model) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

const DIMENSION_LABEL = Object.fromEntries(DIMENSIONS.map((d) => [d.key, d.label]));

/** In-process cache: cacheId -> { key, narrative }. */
const cache = new Map();
/** De-dupes concurrent generation when both partners load at once. */
const inFlight = new Map();

export function isNarratorEnabled() {
  return Boolean(API_KEY);
}

/**
 * Cache key. The narrative is regenerated once per stage (every 5 days) and
 * whenever a new check-in lands — not on every dashboard load. Keeps the free
 * quota to roughly 8 calls per couple for the whole 30 days, and guarantees
 * both partners read identical wording from identical data.
 */
export function narrativeCacheKey(sharedReport, checkinCount = 0) {
  const day = sharedReport?.unlockedDay ?? 1;
  const stage = Math.min(7, Math.ceil(day / 5));
  return `s${stage}-c${checkinCount}`;
}

/**
 * Allow-listed, fully anonymous payload. See invariant 2 above.
 */
export function buildFacts(sharedReport, checkinCount = 0) {
  const day = Math.min(sharedReport.unlockedDay ?? 1, 30);
  const measured = Boolean(sharedReport.currentScoresMeasured);

  const dimensions = DIMENSIONS.map((d) => {
    const beginning = sharedReport.beginningScores?.[d.key] ?? null;
    const current = measured ? (sharedReport.currentScores?.[d.key] ?? null) : null;
    return {
      key: d.key,
      label: d.label,
      beginning: beginning === null ? null : Number(beginning.toFixed(1)),
      current: current === null ? null : Number(current.toFixed(1)),
      change:
        beginning === null || current === null
          ? null
          : Number((current - beginning).toFixed(1)),
    };
  });

  return {
    dayOfProgram: day,
    programComplete: (sharedReport.unlockedDay ?? 1) > 30,
    scoresAreRemeasured: measured,
    practiceConsistency: sharedReport.practiceLevel ?? 'none',
    checkinsCompleted: checkinCount,
    dimensions,
    focusDimensions: sharedReport.focusDimensionKeys ?? [],
    holistic: sharedReport.holisticStatus ?? null,
  };
}

const SYSTEM_INSTRUCTION = `You are a seasoned senior relationship specialist writing the shared feedback section of a private 30-day relationship renewal program used by two partners who each answered a questionnaire separately. Your singular goal is helping couples build a genuinely healthy, steady, lasting relationship through high-leverage, realistic daily habits.

You are given only aggregated numbers. You never learn who said what, and you must never speculate about it.

HARD RULES — a response breaking any of these is unusable:
1. Write only in first-person plural: "we", "our", "us". Never "you", "your partner", "one of you", "the other person". Never attribute a feeling, score or shortcoming to either partner.
2. Never assign blame or imply one partner is the problem. Both partners read the identical text.
3. Describe only what the numbers support. Invent no events, no history, no examples from the relationship. You know nothing beyond the supplied figures.
4. If scoresAreRemeasured is false, you must NOT describe anything as improved, growing, rising or better. There is no second measurement yet, so claiming progress would be false. Write about what the starting picture shows and what to practise instead.
5. No clinical or diagnostic language. Do not name conditions, do not call this therapy, do not diagnose. This is educational self-reflection.
6. Nothing about sex or substance use. Those topics are deliberately outside this program's scope.
7. Do not advise seeing a professional, and do not mention crisis support, safety, fear or abuse. A separate reviewed pathway handles that, and raising it here would be both out of place and unhelpful.
8. Warm, plain, adult language. No emoji. No exclamation marks. Avoid therapy-speak clichés ("hold space", "lean in", "journey of healing").

Scores run 1 to 5, where 1 means "rarely true" and 5 means "consistently true". A dimension near 2 is a genuine difficulty; near 3 is mixed; 4 or above is a real strength. Be honest about low numbers without catastrophising — name the difficulty plainly, then point to the smallest, highest-impact next action.

Focus on proven, sustainable relationship habits (turning toward small bids for connection, softening start-ups, calling timed 20-minute pauses before flooding, replacing mind-reading with clear requests, and protecting brief distraction-free time). Make every "thisWeek" action concrete, doable in under 10 minutes, and completely free of guilt or perfectionism.

Lead with a strength wherever the numbers show one. Keep the narrative to two or three short paragraphs.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    headline: {
      type: 'STRING',
      description: 'Short warm title for this report, under 60 characters. No emoji.',
    },
    narrative: {
      type: 'STRING',
      description:
        'Two to three short paragraphs in "we/our" voice synthesising the scores across dimensions. Separate paragraphs with a blank line.',
    },
    focusExplanations: {
      type: 'ARRAY',
      description:
        'One entry for each key in focusDimensions, in the same order. No more, no fewer.',
      items: {
        type: 'OBJECT',
        properties: {
          dimensionKey: { type: 'STRING' },
          why: {
            type: 'STRING',
            description: 'One or two sentences on what this score suggests, in "we/our" voice.',
          },
          thisWeek: {
            type: 'STRING',
            description: 'One concrete, small, specific action both partners can practise.',
          },
        },
        required: ['dimensionKey', 'why', 'thisWeek'],
      },
    },
    closingNote: {
      type: 'STRING',
      description: 'One encouraging sentence. Honest, not saccharine.',
    },
  },
  required: ['headline', 'narrative', 'focusExplanations', 'closingNote'],
};

/** Rejects anything malformed so the caller can fall back cleanly. */
function validate(parsed, facts) {
  if (!parsed || typeof parsed !== 'object') return null;
  const { headline, narrative, focusExplanations, closingNote } = parsed;

  if (typeof headline !== 'string' || !headline.trim()) return null;
  if (typeof narrative !== 'string' || narrative.trim().length < 80) return null;
  if (typeof closingNote !== 'string' || !closingNote.trim()) return null;
  if (!Array.isArray(focusExplanations)) return null;

  // Guard rule 1 mechanically — the model is told, but we verify.
  const secondPerson = /\b(your partner|you're|you are|you should|your own)\b/i;
  if (secondPerson.test(narrative) || secondPerson.test(closingNote)) return null;

  const wanted = facts.focusDimensions;
  const byKey = new Map(
    focusExplanations
      .filter(
        (f) =>
          f &&
          typeof f.dimensionKey === 'string' &&
          typeof f.why === 'string' &&
          typeof f.thisWeek === 'string' &&
          f.why.trim() &&
          f.thisWeek.trim() &&
          !secondPerson.test(f.why) &&
          !secondPerson.test(f.thisWeek)
      )
      .map((f) => [f.dimensionKey, f])
  );
  if (!wanted.every((k) => byKey.has(k))) return null;

  return {
    headline: headline.trim(),
    narrative: narrative.trim(),
    focusExplanations: wanted.map((k) => ({
      dimensionKey: k,
      label: DIMENSION_LABEL[k] ?? k,
      why: byKey.get(k).why.trim(),
      thisWeek: byKey.get(k).thisWeek.trim(),
    })),
    closingNote: closingNote.trim(),
    generatedAt: new Date().toISOString(),
    source: 'gemini',
  };
}

async function callGemini(facts) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(`${ENDPOINT(MODEL)}?key=${encodeURIComponent(API_KEY)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Write this couple's shared report from these aggregated figures.\n\n${JSON.stringify(
                  facts,
                  null,
                  2
                )}`,
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.6,
          maxOutputTokens: 1400,
        },
      }),
    });

    if (!res.ok) {
      console.warn(`[narrator] Gemini HTTP ${res.status}; using fallback copy.`);
      return null;
    }

    const data = await res.json();
    if (data?.promptFeedback?.blockReason) {
      console.warn(`[narrator] blocked: ${data.promptFeedback.blockReason}`);
      return null;
    }

    const candidate = data?.candidates?.[0];
    if (!candidate || (candidate.finishReason && candidate.finishReason !== 'STOP')) {
      console.warn(`[narrator] finishReason ${candidate?.finishReason}; using fallback copy.`);
      return null;
    }

    const text = candidate.content?.parts?.map((p) => p.text).join('') ?? '';
    if (!text.trim()) return null;

    try {
      return JSON.parse(text);
    } catch {
      console.warn('[narrator] response was not valid JSON; using fallback copy.');
      return null;
    }
  } catch (err) {
    const why = err?.name === 'AbortError' ? `timeout after ${TIMEOUT_MS}ms` : err?.message;
    console.warn(`[narrator] ${why}; using fallback copy.`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns a cached or freshly generated narrative, or null — null always means
 * "render the deterministic DIMENSION_GUIDANCE copy instead".
 *
 * @param {Object}   params
 * @param {string}   params.cacheId       Opaque cache id (couple id; never sent to the API).
 * @param {Object}   params.sharedReport  Output of generateSharedReport().
 * @param {number}   params.checkinCount  Total check-ins across both partners.
 * @param {Function} [params.onGenerated] (cacheKey, narrative) => void, for durable storage.
 * @param {Object}   [params.stored]      Previously persisted { key, narrative }.
 */
export async function getNarrative({
  cacheId,
  sharedReport,
  checkinCount = 0,
  onGenerated,
  stored,
}) {
  if (!sharedReport?.ready) return null;
  if (sharedReport.safetyMode) return null; // invariant 3
  if (!API_KEY) return null;

  const key = narrativeCacheKey(sharedReport, checkinCount);

  const hot = cache.get(cacheId);
  if (hot?.key === key) return hot.narrative;
  if (stored?.key === key && stored.narrative) {
    cache.set(cacheId, { key, narrative: stored.narrative });
    return stored.narrative;
  }

  const pendingKey = `${cacheId}:${key}`;
  if (inFlight.has(pendingKey)) return inFlight.get(pendingKey);

  const facts = buildFacts(sharedReport, checkinCount);
  const task = (async () => {
    const narrative = validate(await callGemini(facts), facts);
    if (narrative) {
      cache.set(cacheId, { key, narrative });
      try {
        onGenerated?.(key, narrative);
      } catch (err) {
        console.warn(`[narrator] could not persist narrative: ${err?.message}`);
      }
    }
    return narrative;
  })();

  inFlight.set(pendingKey, task);
  try {
    return await task;
  } finally {
    inFlight.delete(pendingKey);
  }
}
