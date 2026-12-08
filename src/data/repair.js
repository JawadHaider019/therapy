/**
 * Rupture path — available on demand, every day, from the dashboard.
 *
 * Why this exists: a 30-day programme with no rupture path assumes 30 good
 * days. Couples who need this programme will have a serious fight somewhere
 * around the middle of it, and that is the moment of both maximum need and
 * maximum churn. Without a route for "today went badly", the only options are
 * to fake a daily review or to quit.
 *
 * Two modes, because they are needed at different moments:
 *   DE_ESCALATION — for right now, mid-argument, when nobody can think.
 *   REPAIR        — for afterwards, once both nervous systems have settled.
 */

export const DE_ESCALATION = {
  title: 'Right now',
  intro:
    'If you are in the middle of it, do not try to resolve anything. Nobody is capable of it at this point and continuing will add damage you then have to repair as well.',
  steps: [
    {
      n: 1,
      heading: 'Stop talking',
      body:
        'Mid-sentence is fine. Nothing either of you says in the next few minutes will help, and some of it will take months to undo.',
    },
    {
      n: 2,
      heading: 'Say the one sentence, then leave the room',
      body:
        '"I am too wound up to do this well. I am not walking out on you. I will come back at [a specific time]." Naming the return time is what separates a pause from abandonment — without it, the pause becomes its own injury.',
    },
    {
      n: 3,
      heading: 'Take at least twenty minutes apart',
      body:
        'Twenty minutes is roughly how long a flooded nervous system needs before reasoning comes back online. Less than that and you will restart where you left off. Do something physical and undemanding — walk, wash up, stand outside.',
    },
    {
      n: 4,
      heading: 'Do not rehearse',
      body:
        'The strong pull during the break is to assemble your case. That is the one thing guaranteed to make the return worse. If your mind keeps going there, deliberately think about the specific thing you need to do tomorrow instead.',
    },
    {
      n: 5,
      heading: 'Come back when you said you would',
      body:
        'Even if nothing is resolved. Even if you are still annoyed. Returning on time is the promise being kept, and that matters more right now than the subject of the argument.',
    },
  ],
};

export const REPAIR = {
  title: 'Afterwards',
  intro:
    'Once you are both calm — hours later, or the next day. The aim is not to establish who was right. It is to get the relationship back to steady so the actual subject can be discussed some other time.',
  steps: [
    {
      n: 1,
      heading: 'Lead with your own part',
      body:
        'Name one specific thing you did that made it worse, without attaching a "but" to it. "I raised my voice and brought up something from last year." Not "I shouted, but you had just…". The "but" deletes everything before it.',
    },
    {
      n: 2,
      heading: 'Apologise for the behaviour, not the argument',
      body:
        '"I am sorry it got like that" apologises for the weather. "I am sorry I said that to you" apologises for something you did. Only the second one repairs anything.',
    },
    {
      n: 3,
      heading: 'Ask what it was like for them',
      body:
        'Then let them answer without correcting their account. Two people never remember the same argument the same way, and resolving that discrepancy is not the task.',
    },
    {
      n: 4,
      heading: 'Agree the one thing that would help next time',
      body:
        'One, from each of you, about your own behaviour. Any more than that will not be remembered.',
    },
    {
      n: 5,
      heading: 'Leave the subject alone for now',
      body:
        'Repair first, subject later — and "later" means a different day, calm, by agreement. Going straight back into the content is how couples end up having the same fight twice in one evening.',
    },
  ],
};

export const AFTER_A_HARD_DAY =
  'Logging a hard day does not break anything. Your streak is intact, the programme has not reset, and your partner is not told that you marked today as hard. Days like this are the normal shape of the work, not evidence against it.';

/** Reasons offered when logging a hard day. Private to the partner logging it. */
export const HARD_DAY_REASONS = [
  { id: 'argument', label: 'We had an argument' },
  { id: 'distance', label: 'We barely spoke' },
  { id: 'overwhelmed', label: 'Too much going on outside the relationship' },
  { id: 'unwell', label: 'One of us was unwell or exhausted' },
  { id: 'unmotivated', label: 'I could not face the exercise today' },
  { id: 'other', label: 'Something else' },
];

export const PAUSE_OPTIONS = [
  { days: 3, label: 'Three days' },
  { days: 7, label: 'A week' },
  { days: 14, label: 'Two weeks' },
];

export const PAUSE_COPY =
  'A pause keeps everything exactly where it is. Nothing expires, nothing resets, and your partner is not notified. Pausing deliberately is a better outcome than drifting away from it and feeling you failed.';
