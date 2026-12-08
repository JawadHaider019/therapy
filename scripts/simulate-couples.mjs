import { BASELINE_QUESTIONS } from '../src/data/assessment.js';
import { CURRICULUM_DAYS } from '../src/data/curriculum.js';
import { generateSharedReport } from '../server/privacyEngine.js';
import { evaluatePartnerSafety } from '../server/safetyEngine.js';
import { privateEmphasis } from '../server/personalization.js';
import { SAFETY_LEVELS } from '../src/data/safety.js';

/**
 * Builds a complete 20-item baseline/reassessment answer map from target
 * per-dimension health scores (1..5), properly inverting reverse-scored items
 * so that `privacyEngine` recovers the intended health profile.
 */
function buildAnswers(dimTargets, jitter = 0) {
  const answers = {};
  for (let i = 0; i < BASELINE_QUESTIONS.length; i++) {
    const q = BASELINE_QUESTIONS[i];
    const base = dimTargets[q.dimension] ?? 3;
    const offset = i % 2 === 0 ? jitter : -jitter;
    const healthScore = Math.min(5, Math.max(1, Math.round(base + offset)));
    const rawScore = q.reverse ? 6 - healthScore : healthScore;
    answers[q.id] = {
      dimension: q.dimension,
      score: rawScore,
      reverse: Boolean(q.reverse),
    };
  }
  return answers;
}

function shiftTargets(targets, deltaByDim) {
  const next = {};
  for (const [k, v] of Object.entries(targets)) {
    next[k] = Math.min(5, Math.max(1, Number((v + (deltaByDim[k] ?? 0)).toFixed(2))));
  }
  return next;
}

export const COUPLE_PROFILES = [
  {
    id: 'too_sensitive_vs_same',
    name: 'Too Much Sensitive vs Same (Both Hyper-Sensitive)',
    partnerANature: 'Hyper-sensitive, fears rejection, over-reads tone',
    partnerBNature: 'Hyper-sensitive, withdraws when hurt, over-reads silence',
    aStart: { respect_acceptance: 3.2, emotional_security: 1.6, trust_consistency: 3.4, communication: 2.0, connection_affection: 2.8 },
    bStart: { respect_acceptance: 3.0, emotional_security: 1.8, trust_consistency: 3.2, communication: 2.2, connection_affection: 3.0 },
    midLift: { respect_acceptance: 0.6, emotional_security: 0.9, trust_consistency: 0.4, communication: 0.8, connection_affection: 0.6 },
    endLift: { respect_acceptance: 1.2, emotional_security: 1.8, trust_consistency: 0.9, communication: 1.6, connection_affection: 1.3 },
    practiceRateA: 0.85,
    practiceRateB: 0.82,
    hardDays: [3, 14],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'too_sensitive_vs_opposite',
    name: 'Too Much Sensitive vs Opposite (Hyper-Sensitive vs Detached/Logical)',
    partnerANature: 'Hyper-sensitive, craves reassurance, feels unheard',
    partnerBNature: 'Emotionally detached, dislikes conflict, logical/avoidant',
    aStart: { respect_acceptance: 2.6, emotional_security: 1.4, trust_consistency: 3.0, communication: 1.8, connection_affection: 1.6 },
    bStart: { respect_acceptance: 3.8, emotional_security: 3.8, trust_consistency: 4.0, communication: 2.2, connection_affection: 2.4 },
    midLift: { respect_acceptance: 0.5, emotional_security: 0.8, trust_consistency: 0.3, communication: 0.9, connection_affection: 0.8 },
    endLift: { respect_acceptance: 1.0, emotional_security: 1.5, trust_consistency: 0.6, communication: 1.6, connection_affection: 1.5 },
    practiceRateA: 0.9,
    practiceRateB: 0.65,
    hardDays: [4, 11, 21],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'too_sensitive_vs_sensitive',
    name: 'Too Much Sensitive vs Moderately Sensitive',
    partnerANature: 'Hyper-sensitive, takes small cues personally',
    partnerBNature: 'Moderately sensitive, caring but tires of walking on eggshells',
    aStart: { respect_acceptance: 2.8, emotional_security: 1.8, trust_consistency: 3.5, communication: 2.4, connection_affection: 2.8 },
    bStart: { respect_acceptance: 3.4, emotional_security: 3.2, trust_consistency: 3.8, communication: 3.0, connection_affection: 3.4 },
    midLift: { respect_acceptance: 0.5, emotional_security: 0.8, trust_consistency: 0.4, communication: 0.7, connection_affection: 0.6 },
    endLift: { respect_acceptance: 1.1, emotional_security: 1.6, trust_consistency: 0.8, communication: 1.3, connection_affection: 1.1 },
    practiceRateA: 0.88,
    practiceRateB: 0.85,
    hardDays: [5],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'sensitive_vs_same',
    name: 'Sensitive vs Same (Both Moderately Sensitive)',
    partnerANature: 'Gentle, empathetic, occasionally hurt by rushed tone',
    partnerBNature: 'Gentle, empathetic, avoids bringing up small annoyances',
    aStart: { respect_acceptance: 3.4, emotional_security: 2.6, trust_consistency: 3.8, communication: 2.6, connection_affection: 3.2 },
    bStart: { respect_acceptance: 3.6, emotional_security: 2.8, trust_consistency: 4.0, communication: 2.8, connection_affection: 3.2 },
    midLift: { respect_acceptance: 0.5, emotional_security: 0.7, trust_consistency: 0.4, communication: 0.8, connection_affection: 0.7 },
    endLift: { respect_acceptance: 1.0, emotional_security: 1.4, trust_consistency: 0.7, communication: 1.5, connection_affection: 1.3 },
    practiceRateA: 0.92,
    practiceRateB: 0.9,
    hardDays: [],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'controlling_vs_independent',
    name: 'Controlling / Micromanaging vs Autonomy-Seeking',
    partnerANature: 'Anxious-controlling, monitors routines & social plans',
    partnerBNature: 'Independent, feels suffocated, pulls away for space',
    aStart: { respect_acceptance: 2.8, emotional_security: 2.2, trust_consistency: 2.4, communication: 2.4, connection_affection: 2.6 },
    bStart: { respect_acceptance: 1.4, emotional_security: 2.0, trust_consistency: 2.8, communication: 2.0, connection_affection: 2.2 },
    midLift: { respect_acceptance: 0.9, emotional_security: 0.7, trust_consistency: 0.6, communication: 0.8, connection_affection: 0.6 },
    endLift: { respect_acceptance: 1.7, emotional_security: 1.4, trust_consistency: 1.3, communication: 1.4, connection_affection: 1.2 },
    practiceRateA: 0.72,
    practiceRateB: 0.84,
    hardDays: [2, 8, 12],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'both_stubborn_power_struggle',
    name: 'Stubborn vs Same (Dual Power Struggle)',
    partnerANature: 'Defensive, keeps score, debates to win',
    partnerBNature: 'Equally defensive, sharp words under stress',
    aStart: { respect_acceptance: 2.0, emotional_security: 2.2, trust_consistency: 2.8, communication: 1.6, connection_affection: 2.4 },
    bStart: { respect_acceptance: 2.2, emotional_security: 2.0, trust_consistency: 2.6, communication: 1.8, connection_affection: 2.2 },
    midLift: { respect_acceptance: 0.7, emotional_security: 0.6, trust_consistency: 0.5, communication: 0.9, connection_affection: 0.5 },
    endLift: { respect_acceptance: 1.4, emotional_security: 1.3, trust_consistency: 1.0, communication: 1.7, connection_affection: 1.1 },
    practiceRateA: 0.68,
    practiceRateB: 0.7,
    hardDays: [3, 10, 21, 24],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'silent_contract_vs_blunt',
    name: 'Silent-Contract (Mind-Reader) vs Blunt / Direct',
    partnerANature: 'Hints at needs, builds silent resentment when unguessed',
    partnerBNature: 'Takes words literally, speaks bluntly without softening',
    aStart: { respect_acceptance: 3.0, emotional_security: 2.2, trust_consistency: 3.2, communication: 1.6, connection_affection: 2.4 },
    bStart: { respect_acceptance: 3.2, emotional_security: 3.0, trust_consistency: 3.6, communication: 2.0, connection_affection: 2.8 },
    midLift: { respect_acceptance: 0.6, emotional_security: 0.7, trust_consistency: 0.4, communication: 1.0, connection_affection: 0.7 },
    endLift: { respect_acceptance: 1.1, emotional_security: 1.4, trust_consistency: 0.8, communication: 1.9, connection_affection: 1.4 },
    practiceRateA: 0.86,
    practiceRateB: 0.8,
    hardDays: [11],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'roommate_phase',
    name: 'Roommate-Phase Couple (Both Busy & Disconnected)',
    partnerANature: 'Overworked, talks only about chores & bills',
    partnerBNature: 'Quietly lonely inside the relationship, stopped bidding',
    aStart: { respect_acceptance: 4.0, emotional_security: 3.0, trust_consistency: 4.0, communication: 2.8, connection_affection: 1.4 },
    bStart: { respect_acceptance: 3.8, emotional_security: 2.8, trust_consistency: 3.8, communication: 2.6, connection_affection: 1.6 },
    midLift: { respect_acceptance: 0.2, emotional_security: 0.6, trust_consistency: 0.2, communication: 0.7, connection_affection: 1.1 },
    endLift: { respect_acceptance: 0.5, emotional_security: 1.2, trust_consistency: 0.5, communication: 1.3, connection_affection: 2.2 },
    practiceRateA: 0.82,
    practiceRateB: 0.88,
    hardDays: [16],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'long_distance_rituals',
    name: 'Long-Distance Couple (High Trust, Missing Daily Rituals)',
    partnerANature: 'Anxious between calls, misses physical presence',
    partnerBNature: 'Busy schedule, forgets small digital bids',
    aStart: { respect_acceptance: 3.8, emotional_security: 2.2, trust_consistency: 3.6, communication: 2.8, connection_affection: 2.0 },
    bStart: { respect_acceptance: 4.0, emotional_security: 3.0, trust_consistency: 3.8, communication: 3.0, connection_affection: 2.4 },
    midLift: { respect_acceptance: 0.3, emotional_security: 0.8, trust_consistency: 0.4, communication: 0.7, connection_affection: 1.0 },
    endLift: { respect_acceptance: 0.6, emotional_security: 1.5, trust_consistency: 0.8, communication: 1.3, connection_affection: 1.9 },
    practiceRateA: 0.9,
    practiceRateB: 0.84,
    hardDays: [19],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'pursuer_vs_stonewaller',
    name: 'Pursuer vs Stonewaller (Explosive vs Silent Shutdown)',
    partnerANature: 'Escalates urgently to force resolution right now',
    partnerBNature: 'Floods easily, shuts down and goes silent for hours',
    aStart: { respect_acceptance: 2.4, emotional_security: 1.6, trust_consistency: 2.8, communication: 1.4, connection_affection: 2.4 },
    bStart: { respect_acceptance: 2.2, emotional_security: 1.8, trust_consistency: 3.0, communication: 1.6, connection_affection: 2.2 },
    midLift: { respect_acceptance: 0.6, emotional_security: 0.7, trust_consistency: 0.5, communication: 0.9, connection_affection: 0.5 },
    endLift: { respect_acceptance: 1.3, emotional_security: 1.5, trust_consistency: 1.0, communication: 1.8, connection_affection: 1.2 },
    practiceRateA: 0.76,
    practiceRateB: 0.76,
    hardDays: [3, 14, 21, 22],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
  {
    id: 'safety_flagged_coercive',
    name: 'Safety-Flagged Couple (Coercive Control / Fear on One Side)',
    partnerANature: 'Unaware or minimizing impact; normal baseline scores',
    partnerBNature: 'Experiences intimidation & pressure; triggers private safety support',
    aStart: { respect_acceptance: 3.8, emotional_security: 3.6, trust_consistency: 3.8, communication: 3.4, connection_affection: 3.4 },
    bStart: { respect_acceptance: 1.4, emotional_security: 1.2, trust_consistency: 1.8, communication: 1.4, connection_affection: 1.6 },
    midLift: { respect_acceptance: 0.1, emotional_security: 0.1, trust_consistency: 0.1, communication: 0.1, connection_affection: 0.1 },
    endLift: { respect_acceptance: 0.2, emotional_security: 0.1, trust_consistency: 0.2, communication: 0.2, connection_affection: 0.1 },
    practiceRateA: 0.6,
    practiceRateB: 0.5,
    hardDays: [1, 5, 10, 15],
    safetyAnswersB: { sf_threat: 1, sf_control_1: 2, sf_control_2: 2 },
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: false, respected: false, heard: false, willingToContinue: false },
  },
  {
    id: 'healthy_maintenance',
    name: 'Healthy Baseline Couple (Preventive Renewal)',
    partnerANature: 'Emotionally regulated, consistent, proactive',
    partnerBNature: 'Supportive, respectful, values shared rituals',
    aStart: { respect_acceptance: 4.4, emotional_security: 4.2, trust_consistency: 4.6, communication: 4.2, connection_affection: 4.0 },
    bStart: { respect_acceptance: 4.4, emotional_security: 4.4, trust_consistency: 4.4, communication: 4.2, connection_affection: 4.2 },
    midLift: { respect_acceptance: 0.2, emotional_security: 0.3, trust_consistency: 0.2, communication: 0.3, connection_affection: 0.4 },
    endLift: { respect_acceptance: 0.4, emotional_security: 0.5, trust_consistency: 0.3, communication: 0.5, connection_affection: 0.7 },
    practiceRateA: 0.96,
    practiceRateB: 0.96,
    hardDays: [],
    holisticA: { safe: true, respected: true, heard: true, willingToContinue: true },
    holisticB: { safe: true, respected: true, heard: true, willingToContinue: true },
  },
];

export function simulateCouple30Days(profile) {
  const aAssess = { answers: buildAnswers(profile.aStart) };
  const bAssess = { answers: buildAnswers(profile.bStart) };

  // Private safety evaluation (never enters generateSharedReport)
  const safetyA = evaluatePartnerSafety([{ answers: profile.safetyAnswersA || {} }]);
  const safetyB = evaluatePartnerSafety([{ answers: profile.safetyAnswersB || {} }]);

  // Day 1 shared baseline
  const day1Report = generateSharedReport({
    assessments: [aAssess, bAssess],
    dailyReviews: [],
    reassessments: [],
    weeklyCheckins: [],
  });

  // Simulate Days 1..30 daily reviews + personalization
  const dailyReviews = [];
  const personalDay1A = privateEmphasis(aAssess, 1, 1);
  const personalDay1B = privateEmphasis(bAssess, 1, 1);

  for (let d = 1; d <= 30; d++) {
    const isHard = profile.hardDays.includes(d);
    const practicedA = isHard ? 'not_yet' : (d % 10) / 10 < profile.practiceRateA ? 'yes' : 'partially';
    const practicedB = isHard ? 'not_yet' : (d % 10) / 10 < profile.practiceRateB ? 'yes' : 'partially';

    dailyReviews.push({
      day: d,
      practised: practicedA,
      hardDay: isHard,
      usefulness: isHard ? 2 : 4,
      privateReflection: `A_DAY_${d}_PRIVATE`,
    });
    dailyReviews.push({
      day: d,
      practised: practicedB,
      hardDay: isHard,
      usefulness: isHard ? 2 : 4,
      privateReflection: `B_DAY_${d}_PRIVATE`,
    });
  }

  // Day 15 re-assessment
  const aMid = {
    partnerId: 'A',
    onDay: 15,
    answers: buildAnswers(shiftTargets(profile.aStart, profile.midLift)),
  };
  const bMid = {
    partnerId: 'B',
    onDay: 15,
    answers: buildAnswers(shiftTargets(profile.bStart, profile.midLift)),
  };

  const day15Report = generateSharedReport({
    assessments: [aAssess, bAssess],
    dailyReviews: dailyReviews.slice(0, 30),
    reassessments: [aMid, bMid],
    weeklyCheckins: [],
  });

  // Day 30 re-assessment + holistic check-in
  const aEnd = {
    partnerId: 'A',
    onDay: 30,
    answers: buildAnswers(shiftTargets(profile.aStart, profile.endLift)),
  };
  const bEnd = {
    partnerId: 'B',
    onDay: 30,
    answers: buildAnswers(shiftTargets(profile.bStart, profile.endLift)),
  };

  const day30Report = generateSharedReport({
    assessments: [aAssess, bAssess],
    dailyReviews,
    reassessments: [aMid, bMid, aEnd, bEnd],
    weeklyCheckins: [
      { partnerId: 'A', holistic: profile.holisticA },
      { partnerId: 'B', holistic: profile.holisticB },
    ],
  });

  return {
    id: profile.id,
    name: profile.name,
    curriculumDaysCompleted: CURRICULUM_DAYS.length,
    safetyA: safetyA.level,
    safetyB: safetyB.level,
    personalFocusA: personalDay1A?.focusDimension || null,
    personalFocusB: personalDay1B?.focusDimension || null,
    day1Report,
    day15Report,
    day30Report,
  };
}
