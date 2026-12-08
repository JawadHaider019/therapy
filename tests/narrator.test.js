import { describe, it, expect } from 'vitest';
import { buildFacts, narrativeCacheKey } from '../server/narrator.js';

/**
 * The payload sent to Gemini is the single place the app's privacy promise can
 * break. These tests exist to fail loudly if anyone widens it.
 */

const report = {
  ready: true,
  safetyMode: false,
  unlockedDay: 16,
  beginningScores: {
    respect_acceptance: 2.33,
    emotional_security: 2.0,
    trust_consistency: 3.67,
    communication: 2.67,
    connection_affection: 4.0,
  },
  currentScores: {
    respect_acceptance: 3.0,
    emotional_security: 2.5,
    trust_consistency: 3.67,
    communication: 3.33,
    connection_affection: 4.0,
  },
  currentScoresMeasured: true,
  practiceLevel: 'high',
  focusDimensionKeys: ['emotional_security', 'respect_acceptance', 'communication'],
  holisticStatus: {
    allFeelSafe: true,
    allFeelRespected: true,
    allFeelHeard: false,
    allWillingToContinue: true,
  },
};

describe('buildFacts — privacy allow-list', () => {
  it('leaks no identifiers or free text, however much is bolted onto the report', () => {
    const facts = buildFacts(
      {
        ...report,
        coupleId: 'couple-uuid-1234',
        inviteCode: 'AB12CD',
        partnerId: 'A',
        privateReflection: 'I felt ignored when he came home late again.',
        dailyAnswer: 'It was hard today.',
        answers: { es_1: { dimension: 'emotional_security', score: 1 } },
        safetyCheck: { feelsIntimidated: true },
      },
      2
    );

    const serialized = JSON.stringify(facts);
    for (const forbidden of [
      'couple-uuid-1234',
      'AB12CD',
      'partnerId',
      'ignored',
      'hard today',
      'answers',
      'safetyCheck',
      'feelsIntimidated',
      'privateReflection',
    ]) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it('exposes only the expected top-level keys', () => {
    expect(Object.keys(buildFacts(report, 2)).sort()).toEqual([
      'checkinsCompleted',
      'dayOfProgram',
      'dimensions',
      'focusDimensions',
      'holistic',
      'practiceConsistency',
      'programComplete',
      'scoresAreRemeasured',
    ]);
  });

  it('rounds scores to one decimal, matching what the UI shows', () => {
    const facts = buildFacts(report, 1);
    const security = facts.dimensions.find((d) => d.key === 'emotional_security');
    expect(security.beginning).toBe(2);
    expect(security.current).toBe(2.5);
    expect(security.change).toBe(0.5);
  });
});

describe('buildFacts — measurement honesty', () => {
  it('withholds current scores entirely when nothing has been re-measured', () => {
    const facts = buildFacts({ ...report, currentScoresMeasured: false }, 0);
    expect(facts.scoresAreRemeasured).toBe(false);
    for (const dim of facts.dimensions) {
      expect(dim.current).toBeNull();
      expect(dim.change).toBeNull();
      expect(dim.beginning).not.toBeNull();
    }
  });
});

describe('narrativeCacheKey', () => {
  it('is stable within a stage so both partners read identical wording', () => {
    expect(narrativeCacheKey({ unlockedDay: 11 }, 0)).toBe(
      narrativeCacheKey({ unlockedDay: 15 }, 0)
    );
  });

  it('changes at a stage boundary and on a new check-in', () => {
    expect(narrativeCacheKey({ unlockedDay: 15 }, 0)).not.toBe(
      narrativeCacheKey({ unlockedDay: 16 }, 0)
    );
    expect(narrativeCacheKey({ unlockedDay: 15 }, 0)).not.toBe(
      narrativeCacheKey({ unlockedDay: 15 }, 1)
    );
  });
});
