/**
 * Suitability screen — "is this the right programme for us right now?"
 *
 * The app previously had no way to recognise when it was the wrong tool. A
 * self-guided course cannot help with an unaddressed betrayal, an untreated
 * depression, or one partner quietly deciding whether to leave — and running
 * anyway does real harm, because it occupies the months during which the thing
 * that would have helped did not happen.
 *
 * PRIVATE PER PARTNER, for the same reason the safety screen is. "I am deciding
 * whether to stay" disclosed to the other partner is not a neutral fact. These
 * answers never reach any shared surface.
 *
 * This is advisory, not a gate. It tells the person what it thinks and lets
 * them decide; a programme that locks people out on a questionnaire is both
 * patronising and easy to defeat by lying.
 */

export const SUITABILITY_SCALE = [
  { value: 'no', label: 'No' },
  { value: 'unsure', label: 'Not sure' },
  { value: 'yes', label: 'Yes' },
];

export const SUITABILITY_ITEMS = [
  {
    id: 'su_betrayal',
    text: 'Is there a betrayal of trust between us that has never properly been talked through?',
    because:
      'An unaddressed betrayal does not settle under daily exercises. It tends to resurface through every one of them, and the programme becomes a way of not discussing it.',
  },
  {
    id: 'su_deciding',
    text: 'Is either of us privately still deciding whether to stay in this relationship?',
    because:
      'This programme assumes both people have decided they want it to work. Undertaken while one person is deciding, it turns into an audition, and the daily tasks start being performed rather than meant.',
  },
  {
    id: 'su_pressured',
    text: 'Is either of us taking part mainly because the other asked, insisted, or made it a condition?',
    because:
      'Work done to prevent someone from leaving does not produce the change either person is hoping for. It produces compliance, and compliance wears off.',
  },
  {
    id: 'su_mental_health',
    text: 'Is either of us struggling with their mental health in a way that is not currently being treated?',
    because:
      'Low mood, severe anxiety and exhaustion all look like relationship problems from the inside. Treating the person usually moves the relationship more than any exercise will.',
  },
  {
    id: 'su_compulsion',
    text: 'Is there a compulsive habit in our household that is causing damage and that neither of us can get on top of?',
    because:
      'While that continues, the relationship difficulties it causes cannot be practised away. It needs its own specific help first.',
  },
  {
    id: 'su_apart',
    text: 'Are we currently living apart, or separated, with nothing agreed about what happens next?',
    because:
      'The daily tasks assume ordinary shared life — meals, evenings, small frictions. Without that, most of them have nothing to attach to.',
  },
];

export const SUITABILITY_INTRO =
  'Six questions about whether this programme is the right thing for you right now. Only you see your answers, and they are not scored into anything your partner sees. Answering honestly here may save you a month.';

export const SUITABILITY_VERDICTS = {
  good: {
    title: 'This looks like a reasonable fit',
    body: [
      'Nothing you described rules this out. That is not a promise it will work — only that there is no obvious reason it cannot.',
    ],
  },
  caution: {
    title: 'Worth thinking about before you start',
    body: [
      'You were unsure about something that tends to matter. Have a look at what you flagged below.',
      'You can still do the programme. Just go in knowing which part of this is unresolved, so you notice if the daily work starts avoiding it.',
    ],
  },
  poor: {
    title: 'This is probably not the right starting point',
    body: [
      'What you described is the kind of thing a self-guided programme cannot reach, and attempting it anyway tends to cost time rather than save it.',
      'That is not a judgement about your relationship and it does not mean nothing can be done. It means something else needs to come first — usually a conversation with a professional who can address the specific thing, rather than thirty days of general practice.',
      'Only you have seen these answers. Your partner has not been told.',
    ],
  },
};

/** Advisory verdict. 'yes' on anything is a poor fit; 'unsure' is caution. */
export function scoreSuitability(answers = {}) {
  const values = SUITABILITY_ITEMS.map((i) => answers[i.id]);
  if (values.some((v) => v === 'yes')) return 'poor';
  if (values.some((v) => v === 'unsure')) return 'caution';
  return 'good';
}

export function flaggedItems(answers = {}) {
  return SUITABILITY_ITEMS.filter((i) => answers[i.id] === 'yes' || answers[i.id] === 'unsure');
}
