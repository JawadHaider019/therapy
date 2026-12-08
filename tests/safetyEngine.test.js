import { describe, it, expect } from 'vitest';
import { scoreScreen, evaluatePartnerSafety, isScreenDue } from '../server/safetyEngine.js';
import { SAFETY_LEVELS, SAFETY_ITEMS, SCREEN_DUE_DAYS } from '../src/data/safety.js';

const none = Object.fromEntries(SAFETY_ITEMS.map((i) => [i.id, 0]));

describe('scoreScreen', () => {
  it('returns none when nothing is endorsed', () => {
    expect(scoreScreen(none)).toBe(SAFETY_LEVELS.NONE);
  });

  it('routes to support on ANY endorsement of an acute item', () => {
    // "Once or twice" is the lowest non-zero answer; there is no frequency at
    // which a threat is an ordinary relationship problem.
    expect(scoreScreen({ ...none, sf_threat: 1 })).toBe(SAFETY_LEVELS.SUPPORT);
    expect(scoreScreen({ ...none, sf_fear_harm: 1 })).toBe(SAFETY_LEVELS.SUPPORT);
    expect(scoreScreen({ ...none, sf_blocked: 1 })).toBe(SAFETY_LEVELS.SUPPORT);
    expect(scoreScreen({ ...none, sf_objects: 1 })).toBe(SAFETY_LEVELS.SUPPORT);
  });

  it('treats coercive control as cumulative', () => {
    expect(scoreScreen({ ...none, sf_monitor: 1 })).toBe(SAFETY_LEVELS.NONE);
    expect(scoreScreen({ ...none, sf_monitor: 2 })).toBe(SAFETY_LEVELS.CAUTION);
    expect(scoreScreen({ ...none, sf_monitor: 2, sf_isolate: 2 })).toBe(SAFETY_LEVELS.SUPPORT);
  });

  it('ignores unknown item ids rather than scoring them', () => {
    expect(scoreScreen({ ...none, not_a_real_item: 3 })).toBe(SAFETY_LEVELS.NONE);
  });
});

describe('evaluatePartnerSafety', () => {
  it('never silently downgrades after a disclosure', () => {
    // Minimisation after disclosure is common. Quietly withdrawing someone's
    // support view on the strength of a later clear screen is not a call the
    // app should make for them.
    const result = evaluatePartnerSafety([
      { answers: { ...none, sf_threat: 2 }, level: SAFETY_LEVELS.SUPPORT, onDay: 10 },
      { answers: none, level: SAFETY_LEVELS.NONE, onDay: 20 },
    ]);
    expect(result.level).toBe(SAFETY_LEVELS.SUPPORT);
    expect(result.lastScreenedOnDay).toBe(20);
  });

  it('reports acknowledgement so the interrupt stops firing automatically', () => {
    expect(evaluatePartnerSafety([{ level: SAFETY_LEVELS.SUPPORT, onDay: 1 }]).acknowledged).toBe(
      false
    );
    expect(
      evaluatePartnerSafety([
        { level: SAFETY_LEVELS.SUPPORT, onDay: 1, acknowledgedAt: '2026-01-01T00:00:00Z' },
      ]).acknowledged
    ).toBe(true);
  });

  it('is empty-safe', () => {
    expect(evaluatePartnerSafety([]).level).toBe(SAFETY_LEVELS.NONE);
    expect(evaluatePartnerSafety().level).toBe(SAFETY_LEVELS.NONE);
  });
});

describe('isScreenDue', () => {
  it('is due at intake', () => {
    expect(isScreenDue(1, [], SCREEN_DUE_DAYS)).toBe(true);
  });

  it('re-asks at each scheduled day, because intake disclosure is the exception', () => {
    const intake = [{ level: SAFETY_LEVELS.NONE, onDay: 1 }];
    expect(isScreenDue(5, intake, SCREEN_DUE_DAYS)).toBe(false);
    expect(isScreenDue(10, intake, SCREEN_DUE_DAYS)).toBe(true);

    const screenedAt10 = [...intake, { level: SAFETY_LEVELS.NONE, onDay: 10 }];
    expect(isScreenDue(12, screenedAt10, SCREEN_DUE_DAYS)).toBe(false);
    expect(isScreenDue(20, screenedAt10, SCREEN_DUE_DAYS)).toBe(true);
  });
});
