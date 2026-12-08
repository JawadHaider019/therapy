/**
 * Both-directions framing.
 *
 * The daily material in stages 1 and 2 is written as though the reader is the
 * partner who has been controlling, critical, or withdrawing: "notice the urge
 * to direct your partner's harmless choice". Both partners read identical text,
 * so for whoever has been on the receiving end those tasks land as one more
 * reason to examine themselves.
 *
 * Rewriting thirty days of content twice would double the maintenance burden
 * and create two versions that drift apart. Instead each stage carries a short
 * note naming the other direction explicitly, shown alongside the lesson.
 */

export const STAGE_FRAMING = {
  1: {
    heading: 'If this does not sound like you',
    body: 'This stage is written toward whoever has been doing the directing, criticising or withdrawing. If you have mostly been on the receiving end of it, do not go looking for ways to make it about you — reading your own behaviour into someone else\'s pattern is its own kind of harm. Your version of this stage is noticing what you have been absorbing, and whether you have stopped mentioning things that actually matter.',
  },
  2: {
    heading: 'If this does not sound like you',
    body: 'Accepting someone as they are cuts both ways, and so does personal space. If you are the one whose space has been shrinking, this stage is less about granting room and more about taking it back — naming one thing you have quietly given up, without presenting it as a negotiation.',
  },
  3: {
    heading: 'Both directions',
    body: 'Emotional security is built by the partner offering reassurance and by the partner willing to say what they need. If you have been the one managing everything alone, your work here is asking rather than only providing.',
  },
  4: {
    heading: 'Both directions',
    body: 'Affection that has to be requested repeatedly stops feeling like affection. If you are the one who has been doing the asking, this stage is not about trying harder — it is about saying plainly what you have been asking for, once, and seeing what happens.',
  },
  5: {
    heading: 'Both directions',
    body: 'Repair needs one person willing to go first and one willing to accept it. Going first repeatedly while nothing comes back is not repair; it is absorption. If that is your position, notice it rather than increasing your effort.',
  },
  6: {
    heading: 'Both directions',
    body: 'Agreements only hold if both people wrote them. If you find you are the one proposing every principle, that imbalance is itself the thing worth raising before the list gets finalised.',
  },
};

export function framingForStage(stage) {
  return STAGE_FRAMING[stage] ?? null;
}
