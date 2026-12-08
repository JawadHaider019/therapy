/**
 * Scripted joint conversations — one per stage, six in total.
 *
 * Why these exist: the 30 daily tasks are almost all solo and internal
 * ("notice", "write down privately", "remind yourself"). That is useful
 * intrapersonal work, but couples change through structured interaction with
 * each other. These are the only part of the programme both partners do
 * together, out loud, at the same time.
 *
 * The structure is deliberate and should not be loosened:
 *   • One person speaks at a time, for a fixed length.
 *   • The listener's only job is to reflect back before replying.
 *   • Rebuttals are explicitly out of scope.
 *   • Every conversation is time-boxed and has a defined stopping point.
 *
 * Unstructured "let's finally talk about this" conversations are how couples
 * re-injure each other. The turn-taking is what makes these safe to attempt
 * without a therapist in the room.
 */

export const UNIVERSAL_RULES = [
  'Sit down, face each other, and put both phones in another room (if on a video call, close other apps and enable Do Not Disturb).',
  'One person speaks at a time. The other does not interrupt, correct, or defend.',
  'The listener reflects back what they heard before saying anything of their own.',
  'Speak about yourself — "I felt", "I need". Not "you always", "you never".',
  'No examples from more than a month ago. Old evidence turns this into a trial.',
  'Either person can call a pause at any point, no explanation required. A pause is not a failure of the exercise — it is the exercise working.',
  'When the timer ends, stop. Even if it is going well. Especially if it is not.',
];

export const PAUSE_SCRIPT =
  '"I want to keep doing this, but I need to stop for a bit." Then stop. Agree a time to come back — within 24 hours, so it does not become avoidance.';

export const JOINT_CONVERSATIONS = [
  {
    id: 'jc_1',
    stage: 1,
    unlocksAfterDay: 5,
    minutes: 15,
    title: 'How we will argue from now on',
    purpose:
      'Before anything else gets discussed, agree on how disagreements will be conducted. This is the only conversation that makes the other five survivable.',
    beforeYouStart:
      'Do this one when you are both calm and not in the middle of anything unresolved. It is not about a specific fight.',
    steps: [
      {
        who: 'both',
        minutes: 4,
        instruction:
          'Each name one thing the other person does during a disagreement that makes it impossible to keep listening. One thing only. Name the behaviour, not the character — "raising your voice", not "you are aggressive".',
      },
      {
        who: 'both',
        minutes: 4,
        instruction:
          'Each repeat back the one thing your partner named, in your own words, and ask "have I got that right?" Do not explain why you do it. Do not say whether you agree.',
      },
      {
        who: 'both',
        minutes: 5,
        instruction:
          'Agree out loud on three rules for disagreements from today onward. Write them down somewhere you will both see them. Suggested starting point: no insults, no walking out without saying when you will be back, either person can call a 20-minute pause.',
      },
      {
        who: 'both',
        minutes: 2,
        instruction:
          'Each say one sentence: what you will personally do differently next time, not what you want the other to do.',
      },
    ],
    dontDoThis: [
      'Do not use this to list grievances. Three rules, then stop.',
      'Do not negotiate the rules down to nothing. "No insults" has no exceptions.',
    ],
  },
  {
    id: 'jc_2',
    stage: 2,
    unlocksAfterDay: 10,
    minutes: 20,
    title: 'What I need room for',
    purpose:
      'Separate requests for autonomy from accusations of control, so that asking for space stops being heard as a step toward the door.',
    beforeYouStart:
      'Both of you will hear something uncomfortable. That is expected. The rule about not defending matters most in this one.',
    steps: [
      {
        who: 'speaker',
        minutes: 5,
        instruction:
          'Speaker: describe one part of your life that feels smaller than it used to be — a friendship, a hobby, time alone, contact with family. Say what it gave you, and what it would look like to have some of it back. Do not diagnose why it shrank.',
      },
      {
        who: 'listener',
        minutes: 3,
        instruction:
          'Listener: reflect back what they said. Then ask one question whose purpose is to understand, not to challenge. Do not explain, justify, or point out that you never stopped them.',
      },
      {
        who: 'both',
        minutes: 2,
        instruction: 'Swap roles.',
      },
      {
        who: 'speaker',
        minutes: 5,
        instruction: 'Second speaker: same task.',
      },
      {
        who: 'listener',
        minutes: 3,
        instruction: 'Second listener: same task.',
      },
      {
        who: 'both',
        minutes: 2,
        instruction:
          'Each name one specific thing you will make room for this week. Be concrete — a day, a time, a person.',
      },
    ],
    dontDoThis: [
      'Do not treat a request for space as a verdict on the relationship. It usually is not.',
      'Do not offer space you will then make them feel guilty for taking. That is worse than refusing.',
    ],
  },
  {
    id: 'jc_3',
    stage: 3,
    unlocksAfterDay: 15,
    minutes: 20,
    title: 'What steadies me, and what unsettles me',
    purpose:
      'Most reassurance misses because it answers the wrong fear. This conversation is about learning what actually lands.',
    beforeYouStart:
      'You are describing your own internal weather, not grading your partner. Say "I" throughout.',
    steps: [
      {
        who: 'speaker',
        minutes: 5,
        instruction:
          'Speaker: finish these out loud — "I feel steadiest with you when…", "I get unsettled when…", "When I am unsettled, what helps is…". That last one is the important one. Be specific enough to act on: "sit next to me" rather than "be supportive".',
      },
      {
        who: 'listener',
        minutes: 3,
        instruction:
          'Listener: reflect it back, especially the third part. Then say "so when that happens, you want me to ___" and check you have it right.',
      },
      { who: 'both', minutes: 1, instruction: 'Swap roles.' },
      { who: 'speaker', minutes: 5, instruction: 'Second speaker: same task.' },
      { who: 'listener', minutes: 3, instruction: 'Second listener: same task.' },
      {
        who: 'both',
        minutes: 3,
        instruction:
          'Agree one signal either of you can use to say "I need reassurance right now" without having to explain or justify it. A word, a gesture, a text. Agree what the response to it will be.',
      },
    ],
    dontDoThis: [
      'Do not argue that their fear is unreasonable. Whether it is reasonable has no bearing on whether it is there.',
      'Do not promise a response you will not give at 11pm on a bad day.',
    ],
  },
  {
    id: 'jc_4',
    stage: 4,
    unlocksAfterDay: 20,
    minutes: 15,
    title: 'What I miss, and what I noticed',
    purpose:
      'Appreciation out loud, and requests for closeness made as invitations rather than complaints.',
    beforeYouStart:
      'This one is lighter. Do not let it become a conversation about why these things stopped.',
    steps: [
      {
        who: 'both',
        minutes: 5,
        instruction:
          'Each name three specific things your partner has actually done in the last two weeks that you were glad about and may not have mentioned. Specific and recent. Not "you are a good person".',
      },
      {
        who: 'both',
        minutes: 4,
        instruction:
          'Each name one small thing you miss. Phrase it as an invitation with a time attached — "could we have breakfast together on Saturday" rather than "we never spend time together".',
      },
      {
        who: 'both',
        minutes: 4,
        instruction:
          'Say yes to one of them and put it in the calendar now, while you are both sitting here.',
      },
      {
        who: 'both',
        minutes: 2,
        instruction: 'Each say one thing you appreciated about this conversation.',
      },
    ],
    dontDoThis: [
      'Do not answer "I miss X" with "well, I miss Y". Accept the invitation first.',
      'Do not let "we should do this more" substitute for a date in the calendar.',
    ],
  },
  {
    id: 'jc_5',
    stage: 5,
    unlocksAfterDay: 25,
    minutes: 25,
    title: 'The argument we keep having',
    purpose:
      'Most recurring arguments are not about their stated subject and will never be solved. The goal is to understand what each of you is protecting, not to win.',
    beforeYouStart:
      'The hardest of the six. Only attempt it if the first four went reasonably well. If you are already tense, do the repair protocol instead and come back another day.',
    steps: [
      {
        who: 'both',
        minutes: 3,
        instruction:
          'Agree out loud on which recurring argument you are discussing. Name it neutrally, as a topic — "money", "my mother", "evenings". If you cannot agree on a neutral name for it, that is today\'s whole exercise. Stop there.',
      },
      {
        who: 'speaker',
        minutes: 6,
        instruction:
          'Speaker: say what this subject means to you and where that comes from — what you learned about it growing up, what you are afraid of if it goes wrong. You are explaining yourself, not your case.',
      },
      {
        who: 'listener',
        minutes: 4,
        instruction:
          'Listener: reflect back what matters to them and why. Then ask: "what would it mean to you if this went well?" No counter-argument.',
      },
      { who: 'both', minutes: 1, instruction: 'Swap roles.' },
      { who: 'speaker', minutes: 6, instruction: 'Second speaker: same task.' },
      { who: 'listener', minutes: 4, instruction: 'Second listener: same task.' },
      {
        who: 'both',
        minutes: 1,
        instruction:
          'Do not solve it today. Say one sentence each about what you understand now that you did not before. Then stop.',
      },
    ],
    dontDoThis: [
      'Do not try to reach a solution. Attempting one in this conversation is how it turns back into the argument.',
      'Do not use what you learn here as ammunition later. If you cannot promise that, do not do this conversation.',
    ],
  },
  {
    id: 'jc_6',
    stage: 6,
    unlocksAfterDay: 30,
    minutes: 20,
    title: 'What we are keeping',
    purpose:
      'Turn 30 days of practice into a small number of explicit agreements that survive contact with a normal bad week.',
    beforeYouStart:
      'Write this one down. An agreement nobody can quote is not an agreement.',
    steps: [
      {
        who: 'both',
        minutes: 5,
        instruction:
          'Each name the one habit from these 30 days that made the most difference to you. Just one.',
      },
      {
        who: 'both',
        minutes: 6,
        instruction:
          'Write down between three and five principles you are both committing to. Each must be a behaviour, observable by someone else — "we do not go to sleep without saying goodnight", not "we respect each other".',
      },
      {
        who: 'both',
        minutes: 4,
        instruction:
          'Agree what happens when one of you breaks one. Not a punishment — a repair. Who says what, how soon.',
      },
      {
        who: 'both',
        minutes: 5,
        instruction:
          'Put a recurring 15-minute check-in in both calendars, weekly, at a time you are both normally rested. Decide now what you will do if one of you keeps missing it.',
      },
    ],
    dontDoThis: [
      'Do not write ten principles. You will keep three.',
      'Do not write principles that are really demands aimed at the other person.',
    ],
  },
];

export function conversationForStage(stage) {
  return JOINT_CONVERSATIONS.find((c) => c.stage === stage) ?? null;
}

export function availableConversations(day) {
  return JOINT_CONVERSATIONS.filter((c) => day >= c.unlocksAfterDay);
}
