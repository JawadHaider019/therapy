import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  generateSharedReport,
  narrowSharedReportForPartner,
} from '../server/privacyEngine.js';

const ROOT = path.join(import.meta.dirname, '..');
const answer = (dimension, score) => ({ dimension, score });

const bothAssessed = [
  { answers: { q1: answer('communication', 2), q2: answer('trust_consistency', 4) } },
  { answers: { q1: answer('communication', 3), q2: answer('trust_consistency', 3) } },
];

/** Reviews for days 1..n by both partners, i.e. a shared day of n + 1. */
function mutualReviews(n) {
  const out = [];
  for (let d = 1; d <= n; d++) {
    out.push({ day: d, practised: 'yes' }, { day: d, practised: 'yes' });
  }
  return out;
}

describe('narrowSharedReportForPartner', () => {
  const report = generateSharedReport({
    assessments: bothAssessed,
    dailyReviews: mutualReviews(5),
    unlockedDay: 6,
  });

  it('does not disclose the shared day itself', () => {
    expect(report.unlockedDay).toBe(6);
    expect('unlockedDay' in narrowSharedReportForPartner(report, 18)).toBe(false);
  });

  it('keeps a card for every day I have completed, so each day gets its advice', () => {
    // Both partners finished days 1-5. I am on day 6, so days 1-5 are mine.
    const mine = narrowSharedReportForPartner(report, 6);
    expect(Object.keys(mine.dailyMutualAdvice).map(Number).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4, 5,
    ]);
  });

  it('never describes a day ahead of where I am', () => {
    // I am on day 3, so I have completed 1 and 2 — days 3-5 are my partner's
    // business and are not in my payload, even though both of us finished them.
    const mine = narrowSharedReportForPartner(report, 3);
    expect(Object.keys(mine.dailyMutualAdvice).map(Number).sort((a, b) => a - b)).toEqual([1, 2]);
  });

  it('discloses that the partner completed those days, which is the point of the card', () => {
    // Stated as a test rather than left implicit: someone on day 20 whose
    // newest card is day 5 has learnt their partner is on day 5. What is
    // disclosed is completion only — never an answer, rating or reflection.
    const iAmAhead = narrowSharedReportForPartner(report, 20);
    const newest = Math.max(...Object.keys(iAmAhead.dailyMutualAdvice).map(Number));
    expect(newest).toBe(5);

    const card = JSON.stringify(iAmAhead.dailyMutualAdvice[newest]);
    for (const leak of ['yes', 'partially', 'not_yet', 'usefulness', 'reflection']) {
      expect(card.toLowerCase()).not.toContain(leak);
    }
  });

  it('leaves the rest of the report untouched', () => {
    const mine = narrowSharedReportForPartner(report, 3);
    for (const key of [
      'ready',
      'beginningScores',
      'currentScores',
      'focusDimensionKeys',
      'focusAreas',
      'sharedInsights',
      'practiceLevel',
      'recommendedAction',
    ]) {
      expect(mine[key]).toEqual(report[key]);
    }
  });

  it('is safe on a report that is not ready, and on nothing at all', () => {
    const notReady = generateSharedReport({ assessments: [] });
    expect(narrowSharedReportForPartner(notReady, 1).dailyMutualAdvice).toEqual({});
    expect(narrowSharedReportForPartner(null, 1)).toBe(null);
  });
});

describe('the state payload holds no credential', () => {
  const server = fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf-8');
  const stateHandler = server.slice(
    server.indexOf("app.get('/api/me/state'"),
    server.indexOf("/* ------------------------------------------------------- private writes */")
  );

  it('does not return a recovery code from the state endpoint', () => {
    // It used to return `myRecoveryCode: req.token` — the session token itself,
    // on every read, which the client then cached and printed on screen.
    expect(stateHandler).not.toMatch(/myRecoveryCode:\s*\w/);
  });

  it('does not return the shared day or anything derived from it', () => {
    expect(stateHandler).not.toMatch(/^\s*sharedDay[,:]/m);
    expect(stateHandler).not.toMatch(/^\s*aheadOfSharedProgress:/m);
  });

  it('narrows the shared report on the way out', () => {
    expect(stateHandler).toContain('narrowSharedReportForPartner');
  });
});

describe('the browser caches no private state', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf-8');

  it('never writes the state payload to localStorage', () => {
    // Removing it is the point: the payload carries this partner's safety
    // level, suitability verdict and private reflections, and the cache
    // outlived the server-side session.
    expect(app).not.toMatch(/setItem\(\s*STATE_STORAGE_KEY/);
  });

  it('still clears a cache written by an older version', () => {
    expect(app).toMatch(/removeItem\(STATE_STORAGE_KEY\)/);
  });

  it('never writes a recovery code to localStorage', () => {
    expect(app).not.toMatch(/recoveryCode:/);
  });
});

describe('the narrator endpoint is not an open proxy', () => {
  const fn = fs.readFileSync(path.join(ROOT, 'api/narrator.js'), 'utf-8');

  it('requires a bearer token and rejects without one', () => {
    expect(fn).toContain('authorization');
    expect(fn).toMatch(/401/);
  });

  it('checks that the caller belongs to the couple it was given', () => {
    expect(fn).toMatch(/isMember/);
    expect(fn).toMatch(/403/);
  });

  it('limits how often one account can call it', () => {
    expect(fn).toMatch(/429/);
  });
});

describe('the rate limiter cannot be bypassed with a forged header', () => {
  const server = fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf-8');

  it('does not trust X-Forwarded-For unconditionally', () => {
    // `trust proxy: true` makes req.ip client-supplied, and the limiter keys
    // on req.ip, so a fresh header per request bought unlimited guesses.
    expect(server).not.toMatch(/set\(\s*'trust proxy'\s*,\s*true\s*\)/);
    expect(server).toContain('TRUST_PROXY_HOPS');
  });
});
