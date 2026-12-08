/**
 * Day 31 onward — a 12-week maintenance arc.
 *
 * Maintenance was a stub: the same check-in form with a different label.
 * Durability is won after day 30, not before it, so this is where the programme
 * either holds or quietly evaporates.
 *
 * The cadence is deliberately light — one focus per week and one check-in —
 * because the failure mode here is not insufficient material, it is a daily
 * commitment nobody can sustain for three months.
 */

export const MAINTENANCE_WEEKS = [
  {
    week: 1,
    title: 'Keep the check-in',
    focus: 'Hold the weekly 15 minutes you agreed on Day 28. Protect the time before you worry about what goes in it.',
    watchFor: 'Missing it once is ordinary. Missing it twice is how it ends.',
  },
  {
    week: 2,
    title: 'The first lapse',
    focus: 'Something from the 30 days has already slipped. Name which one, out loud, without turning it into an argument about who slipped first.',
    watchFor: 'Treating a lapse as proof the whole thing was pointless.',
  },
  {
    week: 3,
    title: 'Repair under real conditions',
    focus: 'Use the repair steps on something small and current, while the stakes are low enough to practise on.',
    watchFor: 'Saving the protocol for a big fight. It will not be available to you then if you have never used it.',
  },
  {
    week: 4,
    title: 'One month on',
    focus: 'Re-read the principles you wrote on Day 26. Change any that turned out to be aspirations rather than behaviours.',
    watchFor: 'Keeping a principle on the list because removing it feels like a failure.',
  },
  {
    week: 5,
    title: 'Space, again',
    focus: 'Autonomy erodes quietly. Check whether the room you each made in stage 2 is still there.',
    watchFor: 'Space that exists in theory but is paid for in guilt.',
  },
  {
    week: 6,
    title: 'Appreciation out loud',
    focus: 'Three specific, recent things each. The same exercise as Day 17, because it is the first thing to go.',
    watchFor: 'Appreciation that has become a routine phrase rather than a noticed thing.',
  },
  {
    week: 7,
    title: 'The recurring one',
    focus: 'Revisit the argument from Day 24. Not to solve it — to check whether you both still understand what the other is protecting.',
    watchFor: 'Discovering you have resumed the old version of it without noticing.',
  },
  {
    week: 8,
    title: 'Two months on',
    focus: 'Ask each other directly: is this better than it was in week one, and in what specific way?',
    watchFor: 'A yes that neither of you can give an example for.',
  },
  {
    week: 9,
    title: 'Reassurance',
    focus: 'Check the signal you agreed on Day 12 still works, and that the agreed response still happens.',
    watchFor: 'A signal that gets used and then met with irritation.',
  },
  {
    week: 10,
    title: 'Friendship',
    focus: 'Do something together that has nothing to do with the relationship or the household.',
    watchFor: 'Only ever spending structured time on the relationship itself.',
  },
  {
    week: 11,
    title: 'Expectations, revisited',
    focus: 'Day 27 again. Future plans move, and unspoken revisions are where the next round of resentment comes from.',
    watchFor: 'Assuming a conversation you had three months ago still stands.',
  },
  {
    week: 12,
    title: 'Decide what continues',
    focus: 'Three months in. Choose what to keep permanently and what to drop honestly. Then set the next re-assessment date.',
    watchFor: 'Keeping everything, which means keeping nothing.',
  },
];

/** Which maintenance week a couple is in, from the date they finished. */
export function maintenanceWeekFor(completedAt, now = Date.now()) {
  if (!completedAt) return MAINTENANCE_WEEKS[0];
  const elapsedWeeks = Math.floor((now - Date.parse(completedAt)) / (7 * 24 * 60 * 60 * 1000));
  const index = Math.min(MAINTENANCE_WEEKS.length - 1, Math.max(0, elapsedWeeks));
  return MAINTENANCE_WEEKS[index];
}

export const BEYOND_TWELVE_WEEKS =
  'Past twelve weeks, the only thing that reliably matters is the weekly check-in and re-measuring every few months. Everything else is detail.';
