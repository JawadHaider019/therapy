/**
 * Narrator check. Two jobs:
 *
 *   1. PRIVACY AUDIT — prints the exact JSON that would be sent to Gemini, so
 *      you can read it with your own eyes and confirm nothing identifying is
 *      in it. Run this after any change to buildFacts().
 *   2. LIVE CALL — if GEMINI_API_KEY is set, makes one real request and prints
 *      the result, so you can confirm your key, model name and quota work.
 *
 * Usage:  node scripts/narrator-check.mjs
 */
import { generateSharedReport } from '../server/privacyEngine.js';
import { buildFacts, getNarrative, isNarratorEnabled, narrativeCacheKey } from '../server/narrator.js';

const DIMS = {
  ra: 'respect_acceptance', es: 'emotional_security', tc: 'trust_consistency',
  cm: 'communication', ca: 'connection_affection',
};
const answers = (scores) => {
  const out = {};
  for (const [pre, dim] of Object.entries(DIMS))
    for (let i = 1; i <= 3; i++) out[`${pre}_${i}`] = { dimension: dim, score: scores[pre] };
  return out;
};
const ratings = (s) => Object.fromEntries(Object.entries(DIMS).map(([k, d]) => [d, s[k]]));

// A plausible Day-30 couple: both partners re-measured, so progress is real.
const report = generateSharedReport({
  assessments: [
    { answers: answers({ ra: 2, es: 2, tc: 4, cm: 3, ca: 4 }), safetyCheck: {} },
    { answers: answers({ ra: 3, es: 2, tc: 3, cm: 2, ca: 5 }), safetyCheck: {} },
  ],
  dailyReviews: Array.from({ length: 56 }, (_, i) => ({
    day: (i % 28) + 1,
    practised: i % 5 === 0 ? 'partially' : 'yes',
  })),
  weeklyCheckins: [
    {
      partnerId: 'A',
      dimensionRatings: ratings({ ra: 4, es: 3, tc: 4, cm: 4, ca: 5 }),
      holistic: { safe: true, respected: true, heard: true, willingToContinue: true },
    },
    {
      partnerId: 'B',
      dimensionRatings: ratings({ ra: 4, es: 3, tc: 4, cm: 3, ca: 5 }),
      holistic: { safe: true, respected: true, heard: false, willingToContinue: true },
    },
  ],
  unlockedDay: 31,
});

const facts = buildFacts(report, 2);

console.log('='.repeat(72));
console.log('EXACT PAYLOAD SENT TO GEMINI  (read it: nothing here identifies anyone)');
console.log('='.repeat(72));
console.log(JSON.stringify(facts, null, 2));
console.log('\ncache key:', narrativeCacheKey(report, 2));

console.log('\n' + '='.repeat(72));
if (!isNarratorEnabled()) {
  console.log('GEMINI_API_KEY not set — skipping live call.');
  console.log('The app runs fine like this: reports render the deterministic copy.');
  console.log('To test the live path:  GEMINI_API_KEY=... node scripts/narrator-check.mjs');
  console.log('='.repeat(72));
  process.exit(0);
}

console.log(`LIVE CALL  (model: ${process.env.GEMINI_MODEL || 'gemini-2.5-flash'})`);
console.log('='.repeat(72));
const started = Date.now();
const narrative = await getNarrative({ cacheId: 'narrator-check', sharedReport: report, checkinCount: 2 });
const ms = Date.now() - started;

if (!narrative) {
  console.log(`\nFAILED after ${ms}ms — the app would fall back to deterministic copy.`);
  console.log('Check the [narrator] warning above for the reason. Common causes:');
  console.log('  • 400  invalid model name          -> set GEMINI_MODEL to a model your key can use');
  console.log('  • 403  key rejected                -> an AI Studio API key is needed; a consumer');
  console.log('                                        Gemini subscription does not grant API access');
  console.log('  • 429  quota exceeded              -> free-tier rate limit; wait and retry');
  console.log('  • timeout                          -> raise NARRATOR_TIMEOUT_MS');
  process.exit(1);
}

console.log(`\nOK in ${ms}ms\n`);
console.log('HEADLINE:', narrative.headline);
console.log('\nNARRATIVE:\n' + narrative.narrative);
console.log('\nFOCUS:');
for (const f of narrative.focusExplanations) {
  console.log(`  • ${f.label}`);
  console.log(`      why:       ${f.why}`);
  console.log(`      this week: ${f.thisWeek}`);
}
console.log('\nCLOSING:', narrative.closingNote);
