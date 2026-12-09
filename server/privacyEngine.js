/**
 * Deterministic server-side Privacy Analysis Engine.
 *
 * Aggregates both partners' private assessments and reviews into neutral,
 * blameless "we/our" guidance without ever exposing individual answers,
 * explanations, or who said what.
 *
 * NOTE ON SAFETY: this module deliberately accepts NO safety data. A flag on
 * the shared report would disclose which partner raised it, because there are
 * only two people who can see it. Safety is evaluated per partner, privately,
 * in server/safetyEngine.js, and is returned only in that partner's own
 * payload. Do not add a safety parameter here.
 */

import { CURRICULUM_DAYS } from '../src/data/curriculum.js';

export const DIMENSIONS = [
  { key: 'respect_acceptance', label: 'Respect & acceptance' },
  { key: 'emotional_security', label: 'Emotional security' },
  { key: 'trust_consistency', label: 'Trust & consistency' },
  { key: 'communication', label: 'Communication' },
  { key: 'connection_affection', label: 'Connection & affection' },
];

const DIMENSION_GUIDANCE = {
  respect_acceptance: {
    area: 'Respecting individuality & personal boundaries',
    insight:
      'Our relationship needs more room for individuality and less pressure to change each other. Both partners can practice honoring personal choices without judgment.',
    action: 'Start by pausing before offering unsolicited corrections and respecting each other’s personal space.',
  },
  emotional_security: {
    area: 'Emotional security & availability',
    insight:
      'Our relationship needs more emotional availability and calmer reassurance. Both partners can contribute by listening without becoming defensive.',
    action: 'Focus on acknowledging feelings first before trying to solve or debate a disagreement.',
  },
  trust_consistency: {
    area: 'Rebuilding trust & daily consistency',
    insight:
      'Our relationship benefits from smaller, reliable promises kept consistently over time. Both partners can strengthen trust through predictable follow-through.',
    action: 'Make only realistic commitments this week and follow through on small everyday agreements.',
  },
  communication: {
    area: 'Clear, calm communication',
    insight:
      'Our relationship needs clearer, gentler conversations instead of expecting mind-reading or retreating into silence. Both partners can practice expressing needs calmly.',
    action: 'Replace "you always/never" statements with calm "I feel / I need" sharing and intentional listening.',
  },
  connection_affection: {
    area: 'Attention, appreciation & affection',
    insight:
      'Our relationship needs intentional, unpressured quality time and small moments of appreciation. Both partners can notice and turn toward everyday bids for connection.',
    action: 'Create one small daily ritual of undivided attention—a voice note, shared tea, or screen-free check-in.',
  },
};

const SCALE_MAX = 5;
const SCALE_MIN = 1;

const CURRICULUM_BY_DAY = new Map(CURRICULUM_DAYS.map((d) => [d.day, d]));

/** Openings for the shared daily card, rotated so it does not read as a form letter. */
const SHOWED_UP_LINES = [
  'Both of you finished this one.',
  'You both made time for this day.',
  'Both of you came back for this.',
  'You both did this one, separately and privately.',
  'Both of you showed up for this day.',
];

function lowerFirst(text = '') {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * Computes average 1-5 dimension scores from one partner's answers.
 *
 * Reverse-scored items arrive with `reverse: true` and are inverted, so that a
 * high score always means "healthier" regardless of how the item was worded.
 * Without this, the five negatively worded items would pull healthy couples'
 * scores down and distort every ranking downstream.
 *
 * Dimensions with no answers are omitted rather than defaulted to 3 — a silent
 * default of "mixed" is a fabricated data point, and it biased every ranking.
 *
 * @param {Object} answers - map of questionId -> { dimension, score, reverse? }
 */
function computeIndividualDimensionScores(answers = {}) {
  const buckets = {};
  for (const dim of DIMENSIONS) buckets[dim.key] = [];

  for (const entry of Object.values(answers)) {
    if (!entry || !entry.dimension || typeof entry.score !== 'number') continue;
    if (!buckets[entry.dimension]) continue;
    const clamped = Math.min(SCALE_MAX, Math.max(SCALE_MIN, entry.score));
    buckets[entry.dimension].push(
      entry.reverse === true ? SCALE_MAX + SCALE_MIN - clamped : clamped
    );
  }

  const result = {};
  for (const dim of DIMENSIONS) {
    const vals = buckets[dim.key];
    result[dim.key] = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  }
  return result;
}

/** Averages a set of per-partner dimension maps, ignoring nulls. */
function averageAcrossPartners(perPartner) {
  const out = {};
  for (const dim of DIMENSIONS) {
    const vals = perPartner.map((p) => p[dim.key]).filter((v) => typeof v === 'number');
    out[dim.key] = vals.length > 0 ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null;
  }
  return out;
}

/**
 * Finds the most recent re-assessment milestone both partners have completed.
 * This is the only honest source of "current" scores: the same instrument,
 * re-administered, to both people.
 */
function latestMutualReassessment(reassessments = []) {
  const byDay = new Map();
  for (const entry of reassessments) {
    if (!entry || typeof entry.onDay !== 'number') continue;
    if (!byDay.has(entry.onDay)) byDay.set(entry.onDay, new Map());
    byDay.get(entry.onDay).set(entry.partnerId, entry);
  }
  const mutualDays = [...byDay.entries()]
    .filter(([, partners]) => partners.size >= 2)
    .map(([day]) => day)
    .sort((a, b) => b - a);
  if (mutualDays.length === 0) return null;
  const day = mutualDays[0];
  return {
    day,
    scores: averageAcrossPartners(
      [...byDay.get(day).values()].map((e) => computeIndividualDimensionScores(e.answers))
    ),
  };
}

/** Latest weekly check-in per partner, used when no re-assessment exists yet. */
function latestMutualCheckin(weeklyCheckins = []) {
  const latestByPartner = new Map();
  for (const chk of weeklyCheckins) latestByPartner.set(chk.partnerId, chk);
  const list = [...latestByPartner.values()];
  if (list.length < 2) return null;

  const out = {};
  let any = false;
  for (const dim of DIMENSIONS) {
    const vals = list.map((c) => c.dimensionRatings?.[dim.key]).filter((v) => typeof v === 'number');
    if (vals.length > 0) {
      out[dim.key] = Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
      any = true;
    } else {
      out[dim.key] = null;
    }
  }
  return any ? { scores: out } : null;
}

/**
 * Generates a strictly anonymous, blameless shared report from private data.
 *
 * @param {Object} params
 * @param {Array}  params.assessments   Private baseline assessments (0, 1 or 2)
 * @param {Array}  params.reassessments Baseline re-administered at day 15 / 30
 * @param {Array}  params.dailyReviews  Private daily reviews (both partners)
 * @param {Array}  params.weeklyCheckins Private weekly check-ins
 * @param {number} params.unlockedDay   Shared day position (1..31)
 */
export function generateSharedReport({
  assessments = [],
  reassessments = [],
  dailyReviews = [],
  weeklyCheckins = [],
  unlockedDay = 1,
} = {}) {
  const bothAssessed = assessments.length >= 2;

  if (!bothAssessed) {
    return {
      ready: false,
      unlockedDay,
      beginningScores: null,
      currentScores: null,
      currentScoresMeasured: false,
      measurementSource: 'none',
      practiceLevel: 'none',
      focusDimensionKeys: [],
      focusAreas: [],
      sharedInsights: [],
      recommendedAction:
        'Both partners need to complete their private initial assessment before the shared baseline report is generated.',
      holisticStatus: null,
      finalRecommendations: [],
    };
  }

  const beginningScores = averageAcrossPartners(
    assessments.map((a) => computeIndividualDimensionScores(a.answers))
  );

  /**
   * "Current" scores come only from a real second measurement.
   *
   * The previous implementation synthesised progress from task completion
   * (`practisedCount * 0.04`), which told couples their emotional security had
   * improved because they had clicked buttons. Practice consistency is now
   * reported separately as what it is, and never as a score.
   */
  const reassessed = latestMutualReassessment(reassessments);
  const checkedIn = reassessed ? null : latestMutualCheckin(weeklyCheckins);

  let currentScores = { ...beginningScores };
  let currentScoresMeasured = false;
  let measurementSource = 'none';

  if (reassessed) {
    currentScores = { ...beginningScores, ...stripNulls(reassessed.scores) };
    currentScoresMeasured = true;
    measurementSource = `reassessment_day_${reassessed.day}`;
  } else if (checkedIn) {
    currentScores = { ...beginningScores, ...stripNulls(checkedIn.scores) };
    currentScoresMeasured = true;
    measurementSource = 'weekly_checkin';
  }

  /**
   * Bucketed practice signal. Deliberately coarse: an exact count would let one
   * partner subtract their own total and derive the other's.
   *
   * Hard days come out of the denominator rather than counting as misses. The
   * programme offers "today was hard" as a way to keep going without doing the
   * exercise, and promises it costs nothing — but it was landing in the shared
   * report as an unpractised day and pulling the couple's practice level down.
   * A day that was explicitly excused is not a day they failed to show up.
   */
  const practisedCount = dailyReviews.filter((r) => r.practised === 'yes').length;
  const partialCount = dailyReviews.filter((r) => r.practised === 'partially').length;
  const hardDayCount = dailyReviews.filter((r) => r.practised === 'hard_day').length;
  const expected = Math.max(1, (unlockedDay - 1) * 2 - hardDayCount);
  const ratio = (practisedCount + partialCount * 0.5) / expected;
  const practiceLevel =
    dailyReviews.length === 0 ? 'none' : ratio >= 0.75 ? 'high' : ratio >= 0.4 ? 'moderate' : 'low';

  // Rank by current score; dimensions with no data sort last rather than first.
  const ranked = [...DIMENSIONS].sort((a, b) => {
    const av = currentScores[a.key] ?? Infinity;
    const bv = currentScores[b.key] ?? Infinity;
    return av - bv;
  });
  const topFocusDims = ranked.filter((d) => currentScores[d.key] !== null).slice(0, 3);

  let holisticStatus = null;
  const latestHolistic = new Map();
  for (const chk of weeklyCheckins) {
    if (chk.holistic) latestHolistic.set(chk.partnerId, chk.holistic);
  }
  if (latestHolistic.size >= 2) {
    const items = [...latestHolistic.values()];
    holisticStatus = {
      allFeelSafe: items.every((h) => h.safe === true),
      allFeelRespected: items.every((h) => h.respected === true),
      allFeelHeard: items.every((h) => h.heard === true),
      allWillingToContinue: items.every((h) => h.willingToContinue === true),
    };
  }

  const topDimKeys = topFocusDims.map((d) => d.key);
  const customPlan = buildCustomPlan(topDimKeys);
  const dailyMutualAdvice = buildDailyMutualAdvice(dailyReviews, topDimKeys);

  return {
    ready: true,
    unlockedDay,
    beginningScores,
    currentScores,
    currentScoresMeasured,
    measurementSource,
    practiceLevel,
    focusDimensionKeys: topDimKeys,
    focusAreas: topFocusDims.map((d) => DIMENSION_GUIDANCE[d.key].area),
    sharedInsights: topFocusDims.map((d) => DIMENSION_GUIDANCE[d.key].insight),
    recommendedAction: topFocusDims.length
      ? DIMENSION_GUIDANCE[topFocusDims[0].key].action
      : 'Keep practicing the calm communication habits from the daily material.',
    customPlan,
    dailyMutualAdvice,
    holisticStatus,
    finalRecommendations: [
      'Continue the calm communication habits practiced over the 30 days.',
      'Maintain personal freedom and respect each other’s individuality.',
      'Keep weekly relationship maintenance check-ins on your calendar.',
      'Address unresolved concerns early before silent expectations build up.',
    ],
  };
}

/**
 * Shared advice for one day, once BOTH partners have completed that day.
 *
 * Says only that both of them finished, and what the day was about. It never
 * reveals whether either answered "Yes", "Partially" or "Not yet", what either
 * rated the day, what either wrote, or which of them finished first — so there
 * is nothing here one partner can read as a verdict on the other.
 *
 * The wording is deterministic and shared by both backends. It used to be one
 * fixed paragraph repeated verbatim for every day of the programme; a card
 * that says the same thing on day 2 and day 27 stops being read by either of
 * them. Now it names the day's own work and rotates its opening.
 *
 * @param {Array}  mutualDays  day numbers both partners have completed
 * @param {Array}  focusDimensionKeys the couple's focus dimensions, lowest first
 */
export function dailyMutualAdviceForDays(mutualDays = [], focusDimensionKeys = []) {
  const out = {};
  const primary = focusDimensionKeys[0];
  const secondary = focusDimensionKeys[1];

  for (const raw of mutualDays) {
    const day = Number(raw);
    if (!Number.isInteger(day) || day < 1 || day > 30) continue;

    const content = CURRICULUM_BY_DAY.get(day);
    const opener = SHOWED_UP_LINES[day % SHOWED_UP_LINES.length];
    const subject = content?.title
      ? ` Today's work was ${lowerFirst(content.title)}.`
      : '';

    // Alternates so consecutive days do not close on the same sentence.
    let closing = ' Small and repeated beats large and once.';
    const rotation = day % 3;
    if (rotation === 1 && primary && DIMENSION_GUIDANCE[primary]) {
      closing = ` Worth carrying forward together: ${lowerFirst(
        DIMENSION_GUIDANCE[primary].action
      )}`;
    } else if (rotation === 2 && secondary && DIMENSION_GUIDANCE[secondary]) {
      closing = ` Keep a little room for ${DIMENSION_GUIDANCE[secondary].area.toLowerCase()}.`;
    }

    out[day] = {
      day,
      headline: `Day ${String(day).padStart(2, '0')} · both of you completed this`,
      advice: `${opener}${subject}${closing}`,
    };
  }
  return out;
}

/**
 * Which days BOTH partners have completed.
 *
 * Each partner has at most one review per day, so two reviews for a day means
 * two different people.
 */
export function mutualDaysFromReviews(dailyReviews = []) {
  const counts = new Map();
  for (const r of dailyReviews) {
    if (!r || typeof r.day !== 'number') continue;
    counts.set(r.day, (counts.get(r.day) || 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, n]) => n >= 2)
    .map(([day]) => day)
    .sort((a, b) => a - b);
}

function buildDailyMutualAdvice(dailyReviews = [], focusDimensionKeys = []) {
  return dailyMutualAdviceForDays(mutualDaysFromReviews(dailyReviews), focusDimensionKeys);
}

const DIMENSION_TO_STAGES = {
  respect_acceptance: [1, 2],
  emotional_security: [3, 5],
  trust_consistency: [1, 3],
  communication: [2, 5],
  connection_affection: [4, 6],
};

/**
 * Builds a blameless, generalized 30-day plan emphasis from the couple's
 * lowest-scoring baseline dimensions without exposing who scored what.
 */
function buildCustomPlan(focusDimensionKeys = []) {
  const priorityStages = new Set();
  for (const key of focusDimensionKeys.slice(0, 2)) {
    for (const s of DIMENSION_TO_STAGES[key] || []) {
      priorityStages.add(s);
    }
  }
  const stageIds = [...priorityStages].sort((a, b) => a - b);
  const primaryAreas = focusDimensionKeys
    .slice(0, 2)
    .map((k) => DIMENSION_GUIDANCE[k]?.area)
    .filter(Boolean);

  return {
    priorityStageIds: stageIds,
    summary: primaryAreas.length
      ? `Based on your shared pre-Day 1 quiz, your 30-day plan places extra emphasis on ${primaryAreas.join(' and ')}.`
      : 'Your 30-day plan balances all six stages from foundation to lasting renewal.',
  };
}

/**
 * Narrows the shared report to what one partner may see, for that partner's
 * own payload. Call this on the way out; never store the result.
 *
 * The report is computed at the SHARED day — min(dayA, dayB) — and two of its
 * fields spelled that number out to whoever read the response:
 *
 *   • `unlockedDay` was the shared day itself. A partner on day 18 who sees 6
 *     knows exactly where the other one stopped.
 *   • `dailyMutualAdvice` is keyed by every day both partners finished, so a
 *     partner reading it learns where the other one has got to.
 *
 * `unlockedDay` is dropped rather than clamped, because clamping it to my own
 * day would state something untrue about which day the figures describe.
 *
 * THE ADVICE MAP IS A DELIBERATE EXCEPTION, and it is worth being plain about
 * what it costs. The programme shows both partners a card for each day they
 * have both completed, so the existence of that card necessarily says the
 * other person completed that day. Entries are limited to days THIS partner
 * has finished, so the report never describes a day ahead of where they are —
 * but within their own completed days, the last card they see is the last day
 * their partner finished. Someone on day 20 whose newest card is day 6 knows
 * their partner is on day 6.
 *
 * That is the price of the feature and it is not hidden: what is disclosed is
 * completion and nothing else — never an answer, a rating, a reflection, or
 * who got there first. If the pace disclosure matters more than the daily card
 * in some deployment, narrow this to day 1 and the card becomes a day-1-only
 * card again.
 *
 * @param {Object} sharedReport - output of generateSharedReport()
 * @param {number} myDay        - the requesting partner's own day
 */
export function narrowSharedReportForPartner(sharedReport, myDay) {
  if (!sharedReport || typeof sharedReport !== 'object') return sharedReport;

  const advice = sharedReport.dailyMutualAdvice || {};
  const visible = {};
  // Days this partner has themselves completed: 1 .. myDay - 1.
  const furthest = Number.isInteger(Number(myDay)) ? Number(myDay) - 1 : 0;
  for (const [key, entry] of Object.entries(advice)) {
    if (Number(key) <= furthest) visible[key] = entry;
  }

  const { unlockedDay, ...rest } = sharedReport;
  return { ...rest, dailyMutualAdvice: visible };
}

function stripNulls(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => typeof v === 'number'));
}
