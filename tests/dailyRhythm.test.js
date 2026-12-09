import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  dailyMutualAdviceForDays,
  generateSharedReport,
  mutualDaysFromReviews,
} from '../server/privacyEngine.js';
import { CURRICULUM_DAYS } from '../src/data/curriculum.js';

const ROOT = path.join(import.meta.dirname, '..');
const answer = (dimension, score) => ({ dimension, score });
const assessments = [
  { answers: { q1: answer('communication', 2), q2: answer('trust_consistency', 4) } },
  { answers: { q1: answer('communication', 3), q2: answer('trust_consistency', 3) } },
];

describe('shared advice lands after each day both partners complete', () => {
  it('counts a day as mutual only when two people have completed it', () => {
    expect(
      mutualDaysFromReviews([
        { day: 1, practised: 'yes' },
        { day: 1, practised: 'partially' },
        { day: 2, practised: 'yes' },
      ])
    ).toEqual([1]);
  });

  it('produces a card for every mutual day, not just day 1', () => {
    const reviews = [];
    for (let d = 1; d <= 4; d++) {
      reviews.push({ day: d, practised: 'yes' }, { day: d, practised: 'yes' });
    }
    const report = generateSharedReport({ assessments, dailyReviews: reviews, unlockedDay: 5 });
    expect(Object.keys(report.dailyMutualAdvice).map(Number).sort((a, b) => a - b)).toEqual([
      1, 2, 3, 4,
    ]);
  });

  it('says something different on each day rather than repeating one paragraph', () => {
    const advice = dailyMutualAdviceForDays([1, 2, 3, 4, 5, 6], ['communication', 'trust_consistency']);
    const texts = Object.values(advice).map((a) => a.advice);
    // The old implementation emitted one identical paragraph for all 30 days.
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('names the work of that particular day', () => {
    const day = CURRICULUM_DAYS.find((d) => d.day === 7);
    const advice = dailyMutualAdviceForDays([7], ['communication']);
    const firstWord = day.title.split(' ')[0].toLowerCase();
    expect(advice[7].advice.toLowerCase()).toContain(firstWord);
  });

  it('reveals completion and nothing else — no answer, rating or reflection', () => {
    const advice = dailyMutualAdviceForDays([1, 2, 3], ['communication', 'trust_consistency']);
    const all = JSON.stringify(advice).toLowerCase();
    for (const leak of ['partially', 'not_yet', 'usefulness', 'reflection', 'yes"']) {
      expect(all).not.toContain(leak);
    }
  });

  it('ignores day numbers outside the programme', () => {
    expect(dailyMutualAdviceForDays([0, 31, -1, 'x'], [])).toEqual({});
  });

  it('works with no focus dimensions at all', () => {
    const advice = dailyMutualAdviceForDays([3], []);
    expect(advice[3].advice.length).toBeGreaterThan(20);
  });
});

describe('one day of the programme per day', () => {
  const server = fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf-8');
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/schema_serverless.sql'), 'utf-8');

  it('paces new days on the Express backend', () => {
    expect(server).toContain('DAY_UNLOCK_INTERVAL_MS');
    expect(server).toContain('nextDayAvailableAt');
  });

  it('paces the hard-day route too, or thirty hard days still finishes it', () => {
    const hardDay = server.slice(
      server.indexOf("app.post('/api/me/day/:dayNumber/hard'"),
      server.indexOf("app.post('/api/me/reassessment/:dayNumber'")
    );
    expect(hardDay).toContain('nextDayAvailableAt');
  });

  it('still lets a day already completed be edited', () => {
    const review = server.slice(
      server.indexOf("app.post('/api/me/day/:dayNumber/review'"),
      server.indexOf("app.post('/api/me/day/:dayNumber/hard'")
    );
    // The guard only fires when there is no review for that day yet.
    expect(review).toMatch(/if \(!req\.couple\.privateDailyReviews\[req\.partnerId\]\[day\]\)/);
  });

  it('enforces it in Postgres as well, because that client talks to the database directly', () => {
    expect(sql).toContain('enforce_day_pacing');
    expect(sql).toContain('before insert on public.private_daily_reviews');
  });

  it('tells the client when the next day opens instead of only refusing', () => {
    expect(server).toMatch(/nextDayAvailableAt: nextDayAvailableAt\(couple, partnerId\)/);
    expect(sql).toContain('next_day_available_at');
  });

  it('is configurable, so the simulations and tests can turn it off', () => {
    expect(server).toContain('DAY_UNLOCK_INTERVAL_HOURS');
  });
});

describe('the wording of the daily card has one home', () => {
  it('is not duplicated into PL/pgSQL', () => {
    const sql = fs.readFileSync(path.join(ROOT, 'supabase/schema_serverless.sql'), 'utf-8');
    // The RPC used to embed the day-1 paragraph as a SQL string literal.
    expect(sql).not.toContain('showing up is what creates real change');
    expect(sql).toContain('mutual_completed_days');
  });

  it('is rendered by the adapter from the stored day list', () => {
    const adapter = fs.readFileSync(path.join(ROOT, 'src/api/supabaseAdapter.js'), 'utf-8');
    expect(adapter).toContain('dailyMutualAdviceForDays');
    expect(adapter).not.toContain('daily_mutual_advice');
  });
});
