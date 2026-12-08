/**
 * Private, per-partner emphasis.
 *
 * Both partners previously received byte-identical daily material, even though
 * each one's 20-item baseline was already on file and used for nothing but the
 * shared average. This adds a private line to each partner's own day, derived
 * only from their own answers.
 *
 * It stays private for the obvious reason: "your weakest area is trust" shown
 * to the other partner is an accusation, not a nudge.
 */

/** Which dimension each stage's material principally works on. */
export const STAGE_DIMENSION = {
  1: 'respect_acceptance',
  2: 'respect_acceptance',
  3: 'emotional_security',
  4: 'connection_affection',
  5: 'communication',
  6: 'trust_consistency',
};

/**
 * Micro-practices per dimension. Rotated by day so the same line does not
 * appear every morning for a fortnight.
 */
export const PRIVATE_EMPHASIS = {
  respect_acceptance: {
    label: 'Respect & acceptance',
    why: 'Your own answers put this among your lowest areas, so today is worth spending here even where the main lesson is about something else.',
    practices: [
      'Let one thing go today that you would normally correct. Notice whether anything actually went wrong as a result.',
      'Before you offer an opinion on something that is not yours to decide, wait and see whether it is asked for.',
      'Name one preference of yours out loud today as a preference rather than as the right way to do it.',
    ],
  },
  emotional_security: {
    label: 'Emotional security',
    why: 'This came out among your lowest areas, which usually means difficult things are being carried alone rather than raised.',
    practices: [
      'Say one small true thing today that you would normally keep to yourself. Start small enough that it is not frightening.',
      'When something lands badly today, say so within the hour rather than filing it away.',
      'Notice one moment when you expected a bad reaction and did not get one.',
    ],
  },
  trust_consistency: {
    label: 'Trust & consistency',
    why: 'This scored among your lowest areas, and it rebuilds through very small kept promises rather than large reassurances.',
    practices: [
      'Make one specific promise today small enough that you are certain to keep it, and keep it.',
      'If you cannot do something you said you would, say so before the deadline rather than after.',
      'Notice one thing your partner followed through on this week that you had not acknowledged.',
    ],
  },
  communication: {
    label: 'Communication',
    why: 'This came out among your lowest areas, so the way a thing gets said matters more for you right now than which thing gets said.',
    practices: [
      'Replace one "you always" or "you never" today with a sentence that starts "I felt".',
      'In the next disagreement, say back what you heard before saying what you think.',
      'Ask one question today whose purpose is to understand rather than to make a point.',
    ],
  },
  connection_affection: {
    label: 'Connection & affection',
    why: 'This scored among your lowest areas, which tends to mean small bids for attention are going unnoticed in both directions.',
    practices: [
      'Turn toward one small bid for your attention today instead of finishing what you were doing first.',
      'Say one specific appreciation out loud. Specific and recent, not general.',
      'Protect ten minutes today with no screens in the room.',
    ],
  },
};

/**
 * @param {string[]} weakestKeys  This partner's own lowest dimensions.
 * @param {number}   day          Program day, used to rotate practices.
 * @param {number}   stage        Current stage, to know what the lesson covers.
 */
export function emphasisForDay(weakestKeys = [], day = 1, stage = 1) {
  if (weakestKeys.length === 0) return null;

  const stageDimension = STAGE_DIMENSION[stage];
  const alreadyCovered = weakestKeys.includes(stageDimension);

  // When the day's material already targets a weak area, say so rather than
  // bolting an unrelated extra task onto it.
  if (alreadyCovered) {
    const entry = PRIVATE_EMPHASIS[stageDimension];
    return {
      dimensionKey: stageDimension,
      label: entry.label,
      onTarget: true,
      why: `Today's material is squarely on ${entry.label.toLowerCase()}, which your own answers put among your lowest areas. This is a day to do properly rather than skim.`,
      practice: null,
    };
  }

  const key = weakestKeys[0];
  const entry = PRIVATE_EMPHASIS[key];
  return {
    dimensionKey: key,
    label: entry.label,
    onTarget: false,
    why: entry.why,
    practice: entry.practices[day % entry.practices.length],
  };
}
