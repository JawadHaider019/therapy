/**
 * Per-partner safety evaluation. PRIVATE BY CONSTRUCTION.
 *
 * The original design put a `safetyMode` flag on the SHARED report and showed
 * both partners a card reading "private responses indicate that emotional or
 * physical safety, fear, or intimidation may be present". With exactly two
 * people in a relationship, that discloses who raised it. In a controlling
 * relationship, that disclosure is the dangerous event — the person is then
 * asked about it.
 *
 * So the architecture, not the copy, has to guarantee privacy:
 *
 *   • This module only ever evaluates ONE partner's own screens.
 *   • Its output is returned exclusively in that partner's own payload.
 *   • generateSharedReport() no longer accepts safety data at all, so the
 *     shared surface is structurally incapable of expressing a flag.
 *   • Nothing on the other partner's side changes in any way — no card, no
 *     wording difference, no pacing difference, nothing inferable.
 *
 * Do not add a safety signal to the shared report. The whole point is that
 * there is no channel through which one could be added by accident.
 */

import { SAFETY_ITEMS, SAFETY_LEVELS } from '../src/data/safety.js';

const ITEM_TIER = Object.fromEntries(SAFETY_ITEMS.map((i) => [i.id, i.tier]));

const LEVEL_RANK = {
  [SAFETY_LEVELS.NONE]: 0,
  [SAFETY_LEVELS.CAUTION]: 1,
  [SAFETY_LEVELS.SUPPORT]: 2,
};

/**
 * Scores one completed screen.
 *
 * Acute items (threats, fear of physical harm, being prevented from leaving,
 * property destruction) route to support on ANY endorsement above "never" —
 * there is no frequency at which these are an ordinary relationship problem.
 *
 * Control items describe coercive control, which is cumulative rather than
 * incident-based: two or more occurring "sometimes" or more often is the
 * pattern; one is worth flagging to the person without overriding their
 * programme.
 *
 * @param {Object} answers - map of itemId -> 0..3
 * @returns {string} one of SAFETY_LEVELS
 */
export function scoreScreen(answers = {}) {
  let controlHits = 0;

  for (const [id, raw] of Object.entries(answers)) {
    const tier = ITEM_TIER[id];
    if (!tier) continue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) continue;

    if (tier === 'acute') return SAFETY_LEVELS.SUPPORT;
    if (tier === 'control' && value >= 2) controlHits += 1;
  }

  if (controlHits >= 2) return SAFETY_LEVELS.SUPPORT;
  if (controlHits === 1) return SAFETY_LEVELS.CAUTION;
  return SAFETY_LEVELS.NONE;
}

/**
 * Evaluates one partner's whole screen history.
 *
 * The level never silently decreases. Someone who discloses on Day 10 and then
 * answers "never" to everything on Day 20 has not necessarily become safer —
 * minimisation after disclosure is common, and quietly withdrawing their
 * support view would be the wrong call to make on their behalf. Support stays
 * reachable; they decide whether to use it.
 *
 * @param {Array} screens - this partner's own screens, oldest first
 */
export function evaluatePartnerSafety(screens = []) {
  let level = SAFETY_LEVELS.NONE;
  let lastScreenedAt = null;
  let lastScreenedOnDay = 0;

  for (const screen of screens) {
    const scored = screen?.level ?? scoreScreen(screen?.answers);
    if (LEVEL_RANK[scored] > LEVEL_RANK[level]) level = scored;
    if (screen?.submittedAt) lastScreenedAt = screen.submittedAt;
    if (typeof screen?.onDay === 'number') {
      lastScreenedOnDay = Math.max(lastScreenedOnDay, screen.onDay);
    }
  }

  const acknowledgedAt =
    screens.filter((s) => s?.acknowledgedAt).map((s) => s.acknowledgedAt).pop() ?? null;

  return {
    level,
    lastScreenedAt,
    lastScreenedOnDay,
    screenCount: screens.length,
    // Set once the partner has read their support view and chosen to continue.
    // Only suppresses the automatic interrupt; resources stay reachable.
    acknowledged: Boolean(acknowledgedAt),
    acknowledgedAt,
  };
}

/**
 * Marks this partner's screens as read, so the automatic support interrupt
 * stops firing. Resources stay reachable; only the interrupt is suppressed.
 *
 * This lives here, and both backends call it, because the field name is a
 * contract with evaluatePartnerSafety() above and the two had already drifted:
 * the Supabase path wrote a boolean `acknowledged`, which nothing reads, so
 * acknowledgement never took and the full-screen support page re-appeared on
 * every load for someone who had read it and chosen to continue. One function,
 * one field name, no drift.
 *
 * @param {Array} screens - this partner's own screens
 * @param {string} [at]   - ISO timestamp, for deterministic tests
 */
export function acknowledgeScreens(screens = [], at = new Date().toISOString()) {
  return screens.map((screen) => ({
    ...screen,
    acknowledgedAt: screen?.acknowledgedAt || at,
  }));
}

/**
 * Whether the screen should be presented now. Asked at intake, then again on
 * each day in SCREEN_DUE_DAYS, because disclosure at intake is the exception
 * rather than the rule.
 *
 * A deferral — "not right now" — holds the screen back for deferDays and then
 * it comes due again. It is not a refusal and it is not recorded as a screen:
 * nothing is scored, and the person is asked once more when they may be alone.
 * Deferring forever is allowed too, by deferring each time; the app does not
 * get to insist.
 *
 * @param {number} myDay
 * @param {Array}  screens   this partner's completed screens
 * @param {Array}  dueDays   SCREEN_DUE_DAYS
 * @param {Object} [options]
 * @param {Array}  [options.deferrals] [{ onDay, deferredOnDay }]
 * @param {number} [options.deferDays]
 */
export function isScreenDue(myDay, screens = [], dueDays = [], options = {}) {
  const { deferrals = [], deferDays = 0 } = options;
  const checkpoint = dueCheckpoint(myDay, screens, dueDays);
  if (checkpoint === null) return false;

  return !deferrals.some((d) => {
    if (!d || Number(d.onDay) !== checkpoint) return false;
    const since = Number(d.deferredOnDay ?? d.onDay);
    return Number.isFinite(since) && myDay < since + deferDays;
  });
}

/**
 * Which checkpoint is asking: 0 for intake, otherwise the day in dueDays that
 * has come round, or null when none has.
 *
 * The server works this out rather than taking it from the request, so a
 * deferral is recorded against the checkpoint that is actually outstanding.
 * If two checkpoints are pending at once — someone who moved several days in
 * one sitting — the later one stands for both, so deferring answers the
 * question once instead of asking it twice in a row.
 */
export function dueCheckpoint(myDay, screens = [], dueDays = []) {
  if (screens.length === 0) return 0;
  const last = evaluatePartnerSafety(screens).lastScreenedOnDay;
  const pending = dueDays.filter((d) => myDay >= d && last < d);
  return pending.length > 0 ? Math.max(...pending) : null;
}
