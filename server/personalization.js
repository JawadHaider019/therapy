/**
 * Private per-partner personalisation.
 *
 * Derived from ONE partner's own baseline answers and returned only in that
 * partner's payload. Never aggregated, never shared, never shown to the other
 * partner — "your weakest area is trust" is an accusation when the other person
 * reads it.
 */

import { DIMENSIONS } from './privacyEngine.js';
import { emphasisForDay } from '../src/data/emphasis.js';

const SCALE_MAX = 5;
const SCALE_MIN = 1;

/** One partner's own per-dimension averages, with reverse items inverted. */
export function ownDimensionScores(answers = {}) {
  const buckets = Object.fromEntries(DIMENSIONS.map((d) => [d.key, []]));

  for (const entry of Object.values(answers)) {
    if (!entry || !entry.dimension || typeof entry.score !== 'number') continue;
    if (!buckets[entry.dimension]) continue;
    const clamped = Math.min(SCALE_MAX, Math.max(SCALE_MIN, entry.score));
    buckets[entry.dimension].push(
      entry.reverse === true ? SCALE_MAX + SCALE_MIN - clamped : clamped
    );
  }

  const out = {};
  for (const dim of DIMENSIONS) {
    const vals = buckets[dim.key];
    out[dim.key] = vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : null;
  }
  return out;
}

/** This partner's own lowest-scoring dimensions. */
export function ownWeakest(answers = {}, count = 2) {
  const scores = ownDimensionScores(answers);
  return DIMENSIONS.filter((d) => scores[d.key] !== null)
    .sort((a, b) => scores[a.key] - scores[b.key])
    .slice(0, count)
    .map((d) => d.key);
}

/**
 * The private emphasis for this partner, for this day.
 * @returns {Object|null} null when there is no assessment to derive it from.
 */
export function privateEmphasis(assessment, day, stage) {
  if (!assessment?.answers) return null;
  return emphasisForDay(ownWeakest(assessment.answers), day, stage);
}
