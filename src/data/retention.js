/**
 * Retention scaffolding.
 *
 * The realistic failure mode of a 30-day self-guided programme is not poor
 * content, it is abandonment around day four to seven. The app previously had
 * nothing between days: no reminder, no reinforcement, no acknowledgement that
 * the first week is the hard part.
 *
 * ⚠️ SCOPE LIMIT, stated rather than implied: everything here is IN-APP. Real
 * reminders need email or push, which means an address or a device token, a
 * sending service, and an unsubscribe path — none of which this app has, and
 * none of which should be added casually to a product holding safety
 * disclosures (a push notification is visible on a lock screen anyone can see).
 * If you add them, make them opt-in, content-free ("your daily step is ready"),
 * and disabled by default for anyone whose safety screen has flagged.
 */

/** Shown on days 1–7, where attrition concentrates. */
export const FIRST_WEEK_SUPPORT = {
  1: 'Day one is the easiest to start and the easiest to overthink. Read it, do the one thing, close the app.',
  2: 'Two days in a row is the whole skill. Nothing today needs to be profound.',
  3: 'Around now the novelty wears off and it starts feeling like homework. That is the normal shape of it, not a sign it is not working.',
  4: 'This is the day most people quietly stop. If today is a bad day, log it as one rather than skipping — it keeps the thread.',
  5: 'End of the first stage. You have done the hardest part, which was starting.',
  6: 'Second stage. The material gets less about stopping things and more about building them.',
  7: 'One week. Worth noticing, even if the week itself was uneven.',
};

/**
 * Spaced repetition. A skill practised once on day three and never revisited is
 * gone by day twenty. From day eight onward, each day surfaces one earlier day
 * for a two-minute revisit, spaced roughly a week back.
 */
export function revisitDayFor(day) {
  if (day < 8) return null;
  const target = day - 7;
  return target >= 1 ? target : null;
}

export const REVISIT_PROMPT =
  'Two minutes: re-read this one and ask whether it actually stuck, or whether it worked for a day and then quietly lapsed.';

/** Honest streak language — a run of days, with hard days counted in. */
export function streakLabel(dailyReviews = {}, day = 1) {
  const completed = Object.keys(dailyReviews).length;
  if (completed === 0) return null;
  if (completed === 1) return 'First day logged';
  if (day > 30) return `All 30 days logged`;
  return `${completed} days logged`;
}
