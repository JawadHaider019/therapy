import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { isScreenDue, dueCheckpoint, scoreScreen } from '../server/safetyEngine.js';
import { generateSharedReport } from '../server/privacyEngine.js';
import { SCREEN_DUE_DAYS, SCREEN_DEFER_DAYS, SAFETY_LEVELS } from '../src/data/safety.js';
import { DECLINED } from '../src/components/QuestionStepper.jsx';

const ROOT = path.join(import.meta.dirname, '..');
const answer = (dimension, score) => ({ dimension, score });

const deferred = (onDay, deferredOnDay) => [{ onDay, deferredOnDay }];
const opts = (deferrals) => ({ deferrals, deferDays: SCREEN_DEFER_DAYS });

describe('the safety screen can be put off', () => {
  it('is due at intake with no screens and no deferral', () => {
    expect(isScreenDue(1, [], SCREEN_DUE_DAYS, opts([]))).toBe(true);
  });

  it('holds back for SCREEN_DEFER_DAYS after "not right now" at intake', () => {
    const d = opts(deferred(0, 1));
    expect(isScreenDue(1, [], SCREEN_DUE_DAYS, d)).toBe(false);
    expect(isScreenDue(1 + SCREEN_DEFER_DAYS - 1, [], SCREEN_DUE_DAYS, d)).toBe(false);
  });

  it('asks again once the deferral runs out — a deferral is not a refusal', () => {
    const d = opts(deferred(0, 1));
    expect(isScreenDue(1 + SCREEN_DEFER_DAYS, [], SCREEN_DUE_DAYS, d)).toBe(true);
  });

  it('lets someone defer every time, because the app does not get to insist', () => {
    let deferrals = deferred(0, 1);
    let day = 1 + SCREEN_DEFER_DAYS;
    expect(isScreenDue(day, [], SCREEN_DUE_DAYS, opts(deferrals))).toBe(true);
    deferrals = [...deferrals, { onDay: 0, deferredOnDay: day }];
    expect(isScreenDue(day, [], SCREEN_DUE_DAYS, opts(deferrals))).toBe(false);
  });

  it('holds back a scheduled checkpoint too, not just intake', () => {
    const screens = [{ level: SAFETY_LEVELS.NONE, onDay: 1, submittedAt: '2026-01-01' }];
    expect(isScreenDue(10, screens, SCREEN_DUE_DAYS, opts([]))).toBe(true);
    expect(isScreenDue(10, screens, SCREEN_DUE_DAYS, opts(deferred(10, 10)))).toBe(false);
    expect(
      isScreenDue(10 + SCREEN_DEFER_DAYS, screens, SCREEN_DUE_DAYS, opts(deferred(10, 10)))
    ).toBe(true);
  });

  it('does not let a deferral of one checkpoint silence the next', () => {
    const screens = [{ level: SAFETY_LEVELS.NONE, onDay: 10, submittedAt: '2026-01-01' }];
    expect(isScreenDue(20, screens, SCREEN_DUE_DAYS, opts(deferred(10, 10)))).toBe(true);
  });
});

describe('dueCheckpoint', () => {
  it('reports intake as 0', () => {
    expect(dueCheckpoint(1, [], SCREEN_DUE_DAYS)).toBe(0);
  });

  it('reports null when nothing is outstanding', () => {
    const screens = [{ level: SAFETY_LEVELS.NONE, onDay: 1, submittedAt: '2026-01-01' }];
    expect(dueCheckpoint(5, screens, SCREEN_DUE_DAYS)).toBe(null);
  });

  it('collapses two outstanding checkpoints into the later one', () => {
    const screens = [{ level: SAFETY_LEVELS.NONE, onDay: 1, submittedAt: '2026-01-01' }];
    expect(dueCheckpoint(25, screens, SCREEN_DUE_DAYS)).toBe(20);
  });
});

describe('a declined item is not an answer of "never"', () => {
  it('scores no level from a screen where everything was declined', () => {
    const all = Object.fromEntries(
      ['sf_threat', 'sf_fear_harm', 'sf_monitor'].map((id) => [id, DECLINED])
    );
    expect(scoreScreen(all)).toBe(SAFETY_LEVELS.NONE);
  });

  it('still routes on the items that were answered', () => {
    expect(scoreScreen({ sf_monitor: DECLINED, sf_threat: 1 })).toBe(SAFETY_LEVELS.SUPPORT);
  });
});

describe('a hard day costs nothing', () => {
  const assessments = [
    { answers: { q1: answer('communication', 3) } },
    { answers: { q1: answer('communication', 3) } },
  ];

  /** Both partners, days 1..n, all practised. */
  const practisedThrough = (n) => {
    const out = [];
    for (let d = 1; d <= n; d++) out.push({ day: d, practised: 'yes' }, { day: d, practised: 'yes' });
    return out;
  };

  it('does not pull the shared practice level down', () => {
    const allPractised = generateSharedReport({
      assessments,
      dailyReviews: practisedThrough(5),
      unlockedDay: 6,
    });

    // Same couple, except one of those ten days was logged as hard.
    const withHardDay = generateSharedReport({
      assessments,
      dailyReviews: [...practisedThrough(4), { day: 5, practised: 'yes' }, { day: 5, practised: 'hard_day' }],
      unlockedDay: 6,
    });

    expect(allPractised.practiceLevel).toBe('high');
    expect(withHardDay.practiceLevel).toBe('high');
  });

  it('is still not counted as practice', () => {
    const onlyHardDays = generateSharedReport({
      assessments,
      dailyReviews: [
        { day: 1, practised: 'hard_day' },
        { day: 1, practised: 'hard_day' },
      ],
      unlockedDay: 2,
    });
    expect(onlyHardDays.practiceLevel).toBe('low');
  });

  it('is recorded as itself on both backends, not as a fabricated rating', () => {
    const adapter = fs.readFileSync(path.join(ROOT, 'src/api/supabaseAdapter.js'), 'utf-8');
    const logHardDay = adapter.slice(
      adapter.indexOf('async logHardDay('),
      adapter.indexOf('async submitWeeklyCheckin(')
    );
    expect(logHardDay).toContain("practised: 'hard_day'");
    expect(logHardDay).not.toContain('usefulness: 3');

    const schema = fs.readFileSync(path.join(ROOT, 'supabase/schema.sql'), 'utf-8');
    expect(schema).toContain("'hard_day'");
  });
});

describe('progress is per partner, including day 1', () => {
  const server = fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf-8');
  const adapter = fs.readFileSync(path.join(ROOT, 'src/api/supabaseAdapter.js'), 'utf-8');

  it('has no day-1 mutual gate on either backend', () => {
    // Finishing day 1 first used to leave you at "come back later" until your
    // partner caught up — the grievance the per-partner design exists to avoid,
    // on the day attrition is highest.
    expect(server).not.toContain('bothDoneDayOne');
    expect(adapter).not.toMatch(/d === 1 && !shared/);
  });

  it('does not promise that a partner unlocks day 2', () => {
    const dash = fs.readFileSync(path.join(ROOT, 'src/components/DashboardView.jsx'), 'utf-8');
    expect(dash).not.toMatch(/unlock Day 2/i);
    expect(dash).not.toMatch(/Day 2 will\s+unlock/i);
  });

  it('computes in-sync for real rather than reporting false forever', () => {
    expect(adapter).not.toContain('inSyncWithPartner: false');
    expect(adapter).toContain('partner_in_sync');
  });
});

describe('quick exit does not wait for the network', () => {
  const quickExit = fs.readFileSync(path.join(ROOT, 'src/components/QuickExit.jsx'), 'utf-8');
  const client = fs.readFileSync(path.join(ROOT, 'src/api/client.js'), 'utf-8');

  it('never awaits the session-end call before leaving', () => {
    expect(quickExit).not.toMatch(/await\s+onExit/);
  });

  it('sends the session-end request with keepalive so it survives the navigation', () => {
    expect(client).toContain('keepalive: true');
  });
});

describe('the demo endpoint is not open in production', () => {
  const server = fs.readFileSync(path.join(ROOT, 'server/index.js'), 'utf-8');

  it('is gated, because it mints both partners a session', () => {
    expect(server).toContain('DEMO_ENABLED');
    expect(server).toMatch(/ALLOW_DEMO/);
  });
});

describe('the recovery RPC is throttled', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/schema_serverless.sql'), 'utf-8');

  it('counts attempts before matching a recovery code', () => {
    const fn = sql.slice(
      sql.indexOf('function public.restore_session_by_code'),
      sql.length
    );
    const body = fn.slice(0, fn.indexOf('$$;'));
    expect(body).toContain('join_attempts');
    expect(body).toMatch(/Too many recovery code attempts/);
  });
});
