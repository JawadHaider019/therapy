export const DIMENSION_LABELS = {
  respect_acceptance: 'Respect & acceptance',
  emotional_security: 'Emotional security',
  trust_consistency: 'Trust & consistency',
  communication: 'Communication',
  connection_affection: 'Connection & affection',
};

/**
 * Initial Baseline Assessment (15 items across 5 dimensions).
 * Strictly focused on emotional connection, respect, trust, communication, and affection.
 * Zero sexual or substance-related questions.
 */
export const BASELINE_QUESTIONS = [
  // Respect & acceptance
  {
    id: 'ra_1',
    dimension: 'respect_acceptance',
    text: 'I feel free to make everyday personal choices (hobbies, friends, routines) without guilt or pressure.',
  },
  {
    id: 'ra_2',
    dimension: 'respect_acceptance',
    text: 'When we disagree, we treat each other with basic respect and avoid harsh or belittling words.',
  },
  {
    id: 'ra_3',
    dimension: 'respect_acceptance',
    text: 'I feel accepted for who I actually am today, not only for who my partner wants me to become.',
  },

  // Emotional security
  {
    id: 'es_1',
    dimension: 'emotional_security',
    text: 'I can share vulnerable feelings or worries without fearing criticism, mockery, or cold withdrawal.',
  },
  {
    id: 'es_2',
    dimension: 'emotional_security',
    text: 'When one of us feels overwhelmed or anxious, the other responds with calm reassurance.',
  },
  {
    id: 'es_3',
    dimension: 'emotional_security',
    text: 'I feel emotionally safe bringing up a difficult topic without it turning into a multi-day silent treatment.',
  },

  // Trust & consistency
  {
    id: 'tc_1',
    dimension: 'trust_consistency',
    text: 'Small everyday promises and plans between us are followed through reliably.',
  },
  {
    id: 'tc_2',
    dimension: 'trust_consistency',
    text: 'We rely on honest communication rather than checking up on or monitoring each other.',
  },
  {
    id: 'tc_3',
    dimension: 'trust_consistency',
    text: 'When a mistake happens, accountability is taken sincerely without shifting blame.',
  },

  // Communication
  {
    id: 'cm_1',
    dimension: 'communication',
    text: 'We express expectations openly instead of hoping the other person will simply read our mind.',
  },
  {
    id: 'cm_2',
    dimension: 'communication',
    text: 'During disagreements, we listen to understand each other rather than only waiting to defend ourselves.',
  },
  {
    id: 'cm_3',
    dimension: 'communication',
    text: 'We know how to pause a heated conversation respectfully and return to it calmly later.',
  },

  // Connection & affection
  {
    id: 'ca_1',
    dimension: 'connection_affection',
    text: 'Our conversations go beyond daily logistics (chores, schedules) into genuine emotional connection.',
  },
  {
    id: 'ca_2',
    dimension: 'connection_affection',
    text: 'Small everyday efforts, kindnesses, and bids for attention are noticed and appreciated.',
  },
  {
    id: 'ca_3',
    dimension: 'connection_affection',
    text: 'Affection and warmth between us feel natural and welcoming rather than obligatory.',
  },
];

export const RATING_SCALE = [
  { value: 1, label: 'Rarely true' },
  { value: 2, label: 'Sometimes' },
  { value: 3, label: 'Mixed' },
  { value: 4, label: 'Often true' },
  { value: 5, label: 'Consistently true' },
];

/**
 * Reverse-scored items. All 15 items above are positively worded, which means an
 * agreeable responder inflates every dimension (acquiescence bias). These five
 * are worded so that agreement indicates a problem; the engine inverts them.
 * One per dimension.
 */
export const REVERSE_QUESTIONS = [
  {
    id: 'ra_r1',
    dimension: 'respect_acceptance',
    reverse: true,
    text: 'I hold back from mentioning plans or preferences because I expect my partner to object.',
  },
  {
    id: 'es_r1',
    dimension: 'emotional_security',
    reverse: true,
    text: 'I keep worries to myself because raising them is not worth the fallout.',
  },
  {
    id: 'tc_r1',
    dimension: 'trust_consistency',
    reverse: true,
    text: 'I find myself quietly checking whether what my partner told me was accurate.',
  },
  {
    id: 'cm_r1',
    dimension: 'communication',
    reverse: true,
    text: 'Our disagreements end with one of us giving up rather than with anything resolved.',
  },
  {
    id: 'ca_r1',
    dimension: 'connection_affection',
    reverse: true,
    text: 'We can go several days without a real conversation and neither of us mentions it.',
  },
];

/** The full baseline instrument: 15 positive + 5 reverse-scored items. */
export const ALL_BASELINE_ITEMS = [...BASELINE_QUESTIONS, ...REVERSE_QUESTIONS];

/** Days on which the baseline is re-administered to measure real change. */
export const REASSESSMENT_DAYS = [15, 30];

/**
 * The two-item feeling-based safety check has been replaced by the behavioural
 * screen in src/data/safety.js, which is evaluated per partner and never
 * reaches any shared surface. See server/safetyEngine.js.
 */
export { SAFETY_ITEMS, SAFETY_SCALE, SCREEN_DUE_DAYS } from './safety.js';
