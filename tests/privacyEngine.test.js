import { describe, it, expect } from 'vitest';
import { generateSharedReport } from '../server/privacyEngine.js';
import {
  BASELINE_QUESTIONS,
  REVERSE_QUESTIONS,
  ALL_BASELINE_ITEMS,
} from '../src/data/assessment.js';
import { SAFETY_ITEMS } from '../src/data/safety.js';
import { CURRICULUM_DAYS } from '../src/data/curriculum.js';
import { JOINT_CONVERSATIONS } from '../src/data/conversations.js';

const answer = (dimension, score, reverse = false) => ({
  dimension,
  score,
  ...(reverse ? { reverse: true } : {}),
});

describe('Privacy Analysis Engine', () => {
  it('waits until both partners submit their baseline assessment', () => {
    const report = generateSharedReport({
      assessments: [{ answers: { ra_1: answer('respect_acceptance', 2) } }],
    });
    expect(report.ready).toBe(false);
    expect(report.beginningScores).toBeNull();
  });

  it('aggregates scores without exposing individual answers or partner attribution', () => {
    const report = generateSharedReport({
      assessments: [
        {
          answers: {
            ra_1: answer('respect_acceptance', 2),
            es_1: answer('emotional_security', 2),
            tc_1: answer('trust_consistency', 4),
            cm_1: answer('communication', 2),
            ca_1: answer('connection_affection', 4),
          },
        },
        {
          answers: {
            ra_1: answer('respect_acceptance', 4),
            es_1: answer('emotional_security', 2),
            tc_1: answer('trust_consistency', 4),
            cm_1: answer('communication', 4),
            ca_1: answer('connection_affection', 4),
          },
        },
      ],
      dailyReviews: [
        { day: 1, practised: 'yes', privateReflection: 'SECRET_PARTNER_A_TEXT' },
        { day: 1, practised: 'yes', privateReflection: 'SECRET_PARTNER_B_TEXT' },
      ],
    });

    expect(report.ready).toBe(true);
    expect(report.beginningScores.respect_acceptance).toBe(3);
    expect(report.beginningScores.emotional_security).toBe(2);

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain('Partner A');
    expect(serialized).not.toContain('Partner B');
    expect(serialized).not.toContain('SECRET_PARTNER_A_TEXT');
    expect(serialized).not.toContain('SECRET_PARTNER_B_TEXT');
  });

  /**
   * The shared report previously carried a `safetyMode` flag and told BOTH
   * partners that "private responses indicate" a safety concern. With two
   * people in the relationship, that disclosed who raised it. The engine must
   * now have no safety channel at all.
   */
  it('has no safety channel on the shared surface, whatever is passed in', () => {
    const report = generateSharedReport({
      assessments: [
        {
          answers: { ra_1: answer('respect_acceptance', 4) },
          safetyCheck: { feelsIntimidated: true, feelsUnsafe: true },
        },
        {
          answers: { ra_1: answer('respect_acceptance', 2) },
          safetyCheck: { feelsIntimidated: true },
        },
      ],
      weeklyCheckins: [
        { partnerId: 'A', dimensionRatings: {}, holistic: { safe: false } },
        { partnerId: 'B', dimensionRatings: {}, holistic: { safe: false } },
      ],
    });

    expect(report.safetyMode).toBeUndefined();
    const serialized = JSON.stringify(report).toLowerCase();
    expect(serialized).not.toContain('intimidat');
    expect(serialized).not.toContain('feelsunsafe');
  });

  it('inverts reverse-scored items so high always means healthier', () => {
    const report = generateSharedReport({
      assessments: [
        // "Rarely true" on a negatively worded item is a GOOD sign -> 5.
        { answers: { cm_r1: answer('communication', 1, true) } },
        { answers: { cm_r1: answer('communication', 1, true) } },
      ],
    });
    expect(report.beginningScores.communication).toBe(5);
  });

  it('omits dimensions with no data instead of defaulting them to 3', () => {
    const report = generateSharedReport({
      assessments: [
        { answers: { ra_1: answer('respect_acceptance', 2) } },
        { answers: { ra_1: answer('respect_acceptance', 2) } },
      ],
    });
    expect(report.beginningScores.respect_acceptance).toBe(2);
    expect(report.beginningScores.communication).toBeNull();
  });

  /**
   * Progress used to be synthesised from task completion
   * (practisedCount * 0.04), so the report could tell a couple their emotional
   * security had improved because they had pressed buttons.
   */
  it('never reports progress without a real second measurement', () => {
    const base = {
      assessments: [
        { answers: { es_1: answer('emotional_security', 2) } },
        { answers: { es_1: answer('emotional_security', 2) } },
      ],
      dailyReviews: Array.from({ length: 60 }, (_, i) => ({ day: i, practised: 'yes' })),
      unlockedDay: 31,
    };

    const inferred = generateSharedReport(base);
    expect(inferred.currentScoresMeasured).toBe(false);
    expect(inferred.measurementSource).toBe('none');
    expect(inferred.currentScores.emotional_security).toBe(
      inferred.beginningScores.emotional_security
    );
    expect(inferred.practiceLevel).toBe('high');

    const measured = generateSharedReport({
      ...base,
      reassessments: [
        { partnerId: 'A', onDay: 30, answers: { es_1: answer('emotional_security', 4) } },
        { partnerId: 'B', onDay: 30, answers: { es_1: answer('emotional_security', 4) } },
      ],
    });
    expect(measured.currentScoresMeasured).toBe(true);
    expect(measured.measurementSource).toBe('reassessment_day_30');
    expect(measured.currentScores.emotional_security).toBe(4);
  });

  it('generates Day 1 mutual advice only after both partners finish Day 1 without exposing selections', () => {
    const assessments = [
      { answers: { es_1: answer('emotional_security', 2) } },
      { answers: { es_1: answer('emotional_security', 3) } },
    ];

    const oneDone = generateSharedReport({
      assessments,
      dailyReviews: [{ day: 1, practised: 'yes', usefulness: 5, privateReflection: 'SECRET_A' }],
    });
    expect(oneDone.dailyMutualAdvice[1]).toBeUndefined();

    const bothDone = generateSharedReport({
      assessments,
      dailyReviews: [
        { day: 1, practised: 'yes', usefulness: 5, privateReflection: 'SECRET_A' },
        { day: 1, practised: 'not_yet', usefulness: 3, privateReflection: 'SECRET_B' },
      ],
    });
    expect(bothDone.dailyMutualAdvice[1]).toBeDefined();
    const text = JSON.stringify(bothDone.dailyMutualAdvice[1]);
    expect(text).not.toContain('SECRET_A');
    expect(text).not.toContain('SECRET_B');
    expect(text).not.toContain('Partner A');
    expect(text).not.toContain('Partner B');
    expect(text).not.toContain('not_yet');

    // Inference-proof check: changing Partner B's selection from 'not_yet' to 'yes'
    // must produce identical shared wording so Partner A cannot deduce Partner B's click.
    const bothYes = generateSharedReport({
      assessments,
      dailyReviews: [
        { day: 1, practised: 'yes', usefulness: 5, privateReflection: 'SECRET_A' },
        { day: 1, practised: 'yes', usefulness: 5, privateReflection: 'SECRET_B' },
      ],
    });
    expect(bothYes.dailyMutualAdvice[1]).toEqual(bothDone.dailyMutualAdvice[1]);
  });
});

describe('Curriculum & Content Boundaries', () => {
  it('provides all 30 days across 6 stages', () => {
    expect(CURRICULUM_DAYS).toHaveLength(30);
    expect(CURRICULUM_DAYS[0].day).toBe(1);
    expect(CURRICULUM_DAYS[29].day).toBe(30);
  });

  it('provides one scripted joint conversation per stage', () => {
    expect(JOINT_CONVERSATIONS).toHaveLength(6);
    expect(JOINT_CONVERSATIONS.map((c) => c.stage)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const c of JOINT_CONVERSATIONS) {
      expect(c.steps.length).toBeGreaterThan(2);
      expect(c.dontDoThis.length).toBeGreaterThan(0);
    }
  });

  it('includes reverse-scored items, one per dimension', () => {
    expect(REVERSE_QUESTIONS).toHaveLength(5);
    expect(new Set(REVERSE_QUESTIONS.map((q) => q.dimension)).size).toBe(5);
    expect(REVERSE_QUESTIONS.every((q) => q.reverse === true)).toBe(true);
    expect(ALL_BASELINE_ITEMS).toHaveLength(20);
  });

  it('contains zero sexual or drug/substance topics', () => {
    const allText = JSON.stringify({
      BASELINE_QUESTIONS,
      REVERSE_QUESTIONS,
      SAFETY_ITEMS,
      CURRICULUM_DAYS,
      JOINT_CONVERSATIONS,
    }).toLowerCase();

    const forbidden = [
      'sexual',
      'intimacy',
      'drug',
      'alcohol',
      'substance',
      'marijuana',
      'cocaine',
    ];
    for (const term of forbidden) {
      expect(allText).not.toContain(term);
    }
  });
});
