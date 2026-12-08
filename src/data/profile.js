/**
 * Private "Get to Know You" onboarding questions shown before the Pre-Day 1 Quiz.
 * Purpose: understand how this partner naturally responds to stress and care
 * so the app frames everything gently without making anyone feel guilty or blamed.
 * Strictly private to this partner—never shared with the other partner.
 */

export const PROFILE_QUESTIONS = [
  {
    id: 'conflictStyle',
    text: 'When tension or a disagreement comes up, what feels most natural to you?',
    options: [
      { value: 'space', label: 'I usually need a little quiet space first before talking' },
      { value: 'talk_now', label: 'I usually want to talk it through right away' },
      { value: 'keep_peace', label: 'I often stay quiet to keep the peace, even when hurt' },
      { value: 'varies', label: 'It depends on the day and how tired I am' },
    ],
  },
  {
    id: 'careNeed',
    text: 'What helps you feel most respected and cared for?',
    options: [
      { value: 'listening', label: 'Calm, undivided listening without interrupting' },
      { value: 'reassurance', label: 'Warm, steady reassurance and kind words' },
      { value: 'autonomy', label: 'Trusting my personal space and everyday choices' },
      { value: 'consistency', label: 'Following through on small everyday promises' },
    ],
  },
  {
    id: 'currentWeight',
    text: 'What feels heaviest for you right now?',
    options: [
      { value: 'guilt', label: 'Speaking up about my needs without feeling guilty' },
      { value: 'calm', label: 'Staying calm when I feel hurt or unheard' },
      { value: 'distance', label: 'Feeling emotionally distant or lonely together' },
      { value: 'hope', label: 'Believing things can genuinely feel warm again' },
    ],
  },
  {
    id: 'setting',
    text: 'Are the two of you currently living in the same place or long-distance?',
    options: [
      { value: 'together', label: 'In the same city / living together' },
      { value: 'long_distance', label: 'Long-distance (different cities or time zones)' },
    ],
  },
];

const STYLE_NOTES = {
  space:
    'Needing quiet space before talking is a normal way of protecting calm—not a flaw. Take every step at a pace that feels safe.',
  talk_now:
    'Wanting to resolve things quickly comes from caring deeply. We’ll help you share your feelings calmly without feeling blamed.',
  keep_peace:
    'Keeping the peace often comes from wanting harmony, even when it leaves you unheard. Your needs matter here—without guilt.',
  varies:
    'Having different energy on different days is completely human. Nothing here expects perfection.',
};

const WEIGHT_NOTES = {
  guilt: 'Answer honestly—nothing you share is used to judge or blame you.',
  calm: 'Every question is private, and you can pause whenever you need a breath.',
  distance: 'Small, gentle steps are enough to begin closing the distance.',
  hope: 'You do not have to fix everything today—one calm day at a time is plenty.',
};

export function buildProfileReassurance(profile) {
  if (!profile) return null;
  const styleLine = STYLE_NOTES[profile.conflictStyle] || STYLE_NOTES.varies;
  const weightLine = WEIGHT_NOTES[profile.currentWeight] || '';
  const ldrLine =
    profile.setting === 'long_distance'
      ? ' Because you are long-distance, daily tasks include call, voice-note, and time-zone adaptations.'
      : '';
  return `${weightLine ? `${styleLine} ${weightLine}` : styleLine}${ldrLine}`;
}
