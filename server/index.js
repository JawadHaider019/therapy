import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { loadDb, saveDb, sweepTempFiles } from './store.js';
import { generateSharedReport, narrowSharedReportForPartner } from './privacyEngine.js';
import {
  acknowledgeScreens,
  dueCheckpoint,
  evaluatePartnerSafety,
  isScreenDue,
  scoreScreen,
} from './safetyEngine.js';
import { getNarrative, isNarratorEnabled, DEFAULT_MODEL } from './narrator.js';
import { rateLimit } from './rateLimit.js';
import { SCREEN_DUE_DAYS, SCREEN_DEFER_DAYS, SAFETY_LEVELS } from '../src/data/safety.js';
import { REASSESSMENT_DAYS } from '../src/data/assessment.js';
import { privateEmphasis } from './personalization.js';
import { scoreSuitability } from '../src/data/suitability.js';

const app = express();
const PORT = process.env.PORT || 3001;

/**
 * Session lifetime. The session used to live in localStorage forever, so a
 * partner on a shared device could open the browser and land straight inside
 * the other person's private reflections. Absolute and idle expiry both apply.
 */
const SESSION_IDLE_MS = 14 * 24 * 60 * 60 * 1000;
const SESSION_ABSOLUTE_MS = 90 * 24 * 60 * 60 * 1000;

app.use(cors());
app.use(express.json());

/**
 * How many reverse proxies sit in front of this server.
 *
 * This was `true`, which means "trust X-Forwarded-For completely". Since the
 * header comes from the client, req.ip became whatever the caller claimed, and
 * the rate limiter keys on req.ip — so a fresh header per request bought
 * unlimited invite-code guesses and defeated the only brute-force protection
 * the join endpoint has.
 *
 * A hop count makes Express take the address that many steps from the right of
 * the chain, which the proxy writes and the client cannot forge. Default 0:
 * trust nothing, use the socket address. Set TRUST_PROXY_HOPS=1 behind a single
 * proxy, and only if you know it overwrites or appends X-Forwarded-For itself.
 */
const TRUST_PROXY_HOPS = Number.parseInt(process.env.TRUST_PROXY_HOPS ?? '0', 10);
app.set(
  'trust proxy',
  Number.isInteger(TRUST_PROXY_HOPS) && TRUST_PROXY_HOPS > 0 ? TRUST_PROXY_HOPS : false
);

/**
 * Invite code.
 *
 * Was 6 characters from Math.random() — about 2 billion combinations from a
 * non-cryptographic PRNG, with no rate limit on the join endpoint. Guessing
 * into a stranger's room was feasible, and the contents are private
 * reflections and safety disclosures.
 *
 * Now 10 characters from crypto.randomBytes over a 32-symbol alphabet with the
 * confusable glyphs (I, O, 0, 1) removed: ~2^50 combinations, and codes that
 * can be read aloud or copied off a screen without errors.
 */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 10;

function randomCode(length) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function generateInviteCode() {
  return randomCode(CODE_LENGTH);
}

/**
 * Recovery code — the credential that restores one partner's own track on a
 * new device. Prefixed so it is never mistaken for an invite code, which is
 * shared with the partner on purpose and is not a secret from them.
 *
 * This used to be the session token itself, returned on every state read,
 * cached in localStorage and printed on the settings screen in plain text. It
 * could not be rotated, it did not expire separately from the session, and
 * anyone who glanced at that screen — in a threat model built around a
 * partner who may be watching — had permanent access to the other person's
 * private reflections and safety history.
 *
 * Now: distinct from the session token, absent from the state payload, shown
 * only when the user deliberately asks, and replaceable.
 */
const RECOVERY_CODE_LENGTH = 16;

function generateRecoveryCode() {
  return `TH-${randomCode(RECOVERY_CODE_LENGTH)}`;
}

/** Constant-time compare, so response timing cannot be used to narrow a guess. */
function codesMatch(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const joinLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many invite code attempts. Please wait a few minutes and try again.',
});

const createLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20 });

/** Back-fills fields added after a couple record was first written. */
function normalizeCouple(couple) {
  couple.privateAssessments ??= {};
  couple.privateDailyReviews ??= { A: {}, B: {} };
  couple.privateWeeklyCheckins ??= { A: [], B: [] };
  couple.privateSafetyScreens ??= { A: [], B: [] };
  couple.privateSafetyDeferrals ??= { A: [], B: [] };
  couple.privateReassessments ??= { A: {}, B: {} };
  couple.privateHardDays ??= { A: {}, B: {} };
  couple.privatePauses ??= {};
  couple.privateConversationLogs ??= { A: {}, B: {} };
  couple.privateSuitability ??= {};
  couple.recoveryCodes ??= {};
  couple.completedAt ??= null;
  for (const p of ['A', 'B']) {
    couple.privateDailyReviews[p] ??= {};
    couple.privateWeeklyCheckins[p] ??= [];
    couple.privateSafetyScreens[p] ??= [];
    couple.privateSafetyDeferrals[p] ??= [];
    couple.privateReassessments[p] ??= {};
    couple.privateHardDays[p] ??= {};
    couple.privateConversationLogs[p] ??= {};
  }
  return couple;
}

function authenticate(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing session token' });

  const db = loadDb();
  const session = db.tokens[token];
  if (!session || !db.couples[session.coupleId]) {
    return res.status(401).json({ error: 'Invalid session token' });
  }

  const now = Date.now();
  const createdAt = session.createdAt ? Date.parse(session.createdAt) : now;
  const lastSeenAt = session.lastSeenAt ? Date.parse(session.lastSeenAt) : now;
  if (now - createdAt > SESSION_ABSOLUTE_MS || now - lastSeenAt > SESSION_IDLE_MS) {
    delete db.tokens[token];
    saveDb(db);
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }

  session.lastSeenAt = new Date(now).toISOString();
  saveDb(db);

  req.db = db;
  req.token = token;
  req.couple = normalizeCouple(db.couples[session.coupleId]);
  req.partnerId = session.partnerId;
  next();
}

function issueToken(db, coupleId, partnerId) {
  const token = uuidv4();
  const now = new Date().toISOString();
  db.tokens[token] = { coupleId, partnerId, createdAt: now, lastSeenAt: now };
  return token;
}

/**
 * Consecutive days this partner has completed, plus one. Capped at 31.
 *
 * Progress is PER PARTNER, not mutual. The original design required both
 * partners to finish a day before either could continue, which handed the
 * partner who was keeping up a built-in grievance ("you are holding us back")
 * and made the app itself a source of pressure. Each person now moves at their
 * own pace; only the shared report waits for both.
 *
 * Day 1 was the exception and should not have been: whoever finished first sat
 * at "day 1 complete, come back later" until the other one caught up, which is
 * the same grievance in the place it does most damage — the first day, before
 * anyone has a reason to persist. The day-1 SHARED ADVICE card still waits for
 * both, because it is about both. Progress does not.
 */
/**
 * One day's session per day.
 *
 * Nothing stopped a person opening the app and clicking through all thirty
 * days in an afternoon, which produces a finished programme and no practice —
 * the material is a daily habit and the gap between the days is the mechanism,
 * not packaging around it. The streak, the reassessments and the shared report
 * all become meaningless if the thirty days happen in one.
 *
 * Twenty hours rather than twenty-four, measured from the last completed day,
 * so somebody who did yesterday's session late in the evening is not shut out
 * of this afternoon. It is deliberately not a calendar-date rule: that would
 * need a timezone from the client, which the client can simply lie about.
 *
 * Day 1 is always available. A logged hard day counts as a completed day, so
 * it is paced the same way — otherwise thirty hard days in a minute still
 * finishes the programme.
 */
const DAY_UNLOCK_INTERVAL_MS =
  Number.parseFloat(process.env.DAY_UNLOCK_INTERVAL_HOURS ?? '20') * 60 * 60 * 1000;

/**
 * When this partner may start their next day, or null if that is now.
 * Based on the most recent completion, whichever day it was for.
 */
function nextDayAvailableAt(couple, partnerId) {
  if (!(DAY_UNLOCK_INTERVAL_MS > 0)) return null;

  const reviews = Object.values(couple.privateDailyReviews[partnerId] || {});
  if (reviews.length === 0) return null;

  const latest = reviews
    .map((r) => Date.parse(r?.submittedAt ?? ''))
    .filter((t) => Number.isFinite(t))
    .sort((a, b) => b - a)[0];
  if (!Number.isFinite(latest)) return null;

  const ready = latest + DAY_UNLOCK_INTERVAL_MS;
  return ready > Date.now() ? new Date(ready).toISOString() : null;
}

/** 429 with the time, so the client can say when rather than just "no". */
function tooSoon(res, availableAt) {
  const retryAfter = Math.max(1, Math.ceil((Date.parse(availableAt) - Date.now()) / 1000));
  res.set('Retry-After', String(retryAfter));
  return res.status(429).json({
    error: 'This programme runs one day at a time. Your next day opens soon.',
    nextDayAvailableAt: availableAt,
    retryAfter,
  });
}

function partnerDay(couple, partnerId) {
  const reviews = couple.privateDailyReviews[partnerId] || {};
  let day = 1;
  for (let d = 1; d <= 30; d++) {
    if (!reviews[d]) break;
    day = d + 1;
  }
  return Math.min(day, 31);
}

function computeCoupleProgress(couple) {
  const dayA = partnerDay(couple, 'A');
  const dayB = partnerDay(couple, 'B');
  // Stamped once, when both partners finish, so the maintenance weeks have a
  // start date that does not move.
  if (!couple.completedAt && dayA > 30 && dayB > 30) {
    couple.completedAt = new Date().toISOString();
  }
  const bothAssessed =
    Boolean(couple.privateAssessments.A) && Boolean(couple.privateAssessments.B);
  // The shared report describes where BOTH partners have been.
  const sharedDay = bothAssessed ? Math.min(dayA, dayB) : 1;

  const reassessments = [];
  for (const p of ['A', 'B']) {
    for (const [day, entry] of Object.entries(couple.privateReassessments[p])) {
      reassessments.push({ ...entry, partnerId: p, onDay: Number(day) });
    }
  }

  const allReviews = [
    ...Object.values(couple.privateDailyReviews.A),
    ...Object.values(couple.privateDailyReviews.B),
  ];
  const allCheckins = [
    ...couple.privateWeeklyCheckins.A.map((c) => ({ ...c, partnerId: 'A' })),
    ...couple.privateWeeklyCheckins.B.map((c) => ({ ...c, partnerId: 'B' })),
  ];

  return {
    dayA,
    dayB,
    sharedDay,
    completedAt: couple.completedAt,
    checkinCount: allCheckins.length,
    // NOTE: no safety data is passed in. See server/safetyEngine.js.
    sharedReport: generateSharedReport({
      assessments: Object.values(couple.privateAssessments),
      reassessments,
      dailyReviews: allReviews,
      weeklyCheckins: allCheckins,
      unlockedDay: sharedDay,
    }),
  };
}

/* ------------------------------------------------------------------ rooms */

app.post('/api/couples/create', createLimiter, (req, res) => {
  const db = loadDb();
  const coupleId = uuidv4();
  const inviteCode = generateInviteCode();

  db.couples[coupleId] = normalizeCouple({
    id: coupleId,
    inviteCode,
    createdAt: new Date().toISOString(),
    members: { A: true, B: false },
  });
  const token = issueToken(db, coupleId, 'A');
  saveDb(db);

  res.json({ token, partnerId: 'A', inviteCode, coupleId });
});

app.post('/api/couples/join', joinLimiter, (req, res) => {
  const { inviteCode } = req.body || {};
  if (!inviteCode) return res.status(400).json({ error: 'Invite code is required' });

  const db = loadDb();
  const supplied = String(inviteCode).trim().toUpperCase();
  const couple = Object.values(db.couples).find((c) => codesMatch(c.inviteCode, supplied));
  if (!couple) return res.status(404).json({ error: 'Invite code not found' });
  if (couple.members.B) {
    return res.status(409).json({ error: 'Both partner seats are already joined' });
  }

  normalizeCouple(couple);
  couple.members.B = true;
  const token = issueToken(db, couple.id, 'B');
  saveDb(db);

  res.json({ token, partnerId: 'B', inviteCode: couple.inviteCode, coupleId: couple.id });
});

/**
 * Restores one partner's own track from their recovery code, on a new device or
 * after a cleared browser. Issues a fresh session token; the recovery code
 * itself is never a session token.
 *
 * Rate limited like the join endpoint, because this is the other place where
 * guessing a string gets you into somebody's private records.
 */
app.post('/api/couples/restore', joinLimiter, (req, res) => {
  const { recoveryCode } = req.body || {};
  if (!recoveryCode) return res.status(400).json({ error: 'Recovery code is required' });

  const supplied = String(recoveryCode).trim().toUpperCase();
  const db = loadDb();

  let found = null;
  for (const couple of Object.values(db.couples)) {
    for (const partnerId of ['A', 'B']) {
      const stored = couple.recoveryCodes?.[partnerId];
      if (stored && codesMatch(stored, supplied)) found = { couple, partnerId };
    }
  }
  if (!found) return res.status(404).json({ error: 'Recovery code not found' });

  normalizeCouple(found.couple);
  const token = issueToken(db, found.couple.id, found.partnerId);
  saveDb(db);

  res.json({
    token,
    partnerId: found.partnerId,
    inviteCode: found.couple.inviteCode,
    coupleId: found.couple.id,
  });
});

/**
 * Demo room: one call, both partners' session tokens in the response.
 *
 * Useful for development and for the simulation scripts. In production it is
 * an endpoint that hands any caller a complete two-person session, so it is
 * off unless ALLOW_DEMO is set. The room it creates is fresh and holds nobody
 * else's data, but an endpoint that mints sessions does not belong on a
 * deployed app that promises each partner a private space.
 */
const DEMO_ENABLED = process.env.ALLOW_DEMO === 'true' || process.env.NODE_ENV !== 'production';

app.post('/api/demo/setup', createLimiter, (req, res) => {
  if (!DEMO_ENABLED) {
    return res.status(404).json({ error: 'Not found' });
  }

  const db = loadDb();
  const coupleId = uuidv4();
  const inviteCode = generateInviteCode();

  db.couples[coupleId] = normalizeCouple({
    id: coupleId,
    inviteCode,
    isDemo: true,
    createdAt: new Date().toISOString(),
    members: { A: true, B: true },
  });
  const tokenA = issueToken(db, coupleId, 'A');
  const tokenB = issueToken(db, coupleId, 'B');
  saveDb(db);

  res.json({ coupleId, inviteCode, tokenA, tokenB });
});

/* ------------------------------------------------------------------ state */

app.get('/api/me/state', authenticate, async (req, res) => {
  const { couple, partnerId } = req;
  const otherId = partnerId === 'A' ? 'B' : 'A';
  const progress = computeCoupleProgress(couple);

  const myDay = partnerId === 'A' ? progress.dayA : progress.dayB;
  const partnerDayValue = partnerId === 'A' ? progress.dayB : progress.dayA;
  const currentDayForMe = Math.min(myDay, 30);

  /**
   * PRIVATE TO THIS PARTNER ONLY. Derived solely from this partner's own
   * screens. Nothing here reaches the other partner's payload, and the shared
   * report has no safety channel at all.
   */
  const mySafety = evaluatePartnerSafety(couple.privateSafetyScreens[partnerId]);
  const safetyScreenDue = isScreenDue(
    myDay,
    couple.privateSafetyScreens[partnerId],
    SCREEN_DUE_DAYS,
    {
      deferrals: couple.privateSafetyDeferrals[partnerId],
      deferDays: SCREEN_DEFER_DAYS,
    }
  );

  /**
   * Also private to this partner. "Either of us is still deciding whether to
   * stay" is not a neutral fact to surface to the other person.
   */
  const mySuitability = couple.privateSuitability[partnerId] ?? null;
  const suitabilityDue = !mySuitability;

  /**
   * Private emphasis, derived ONLY from this partner's own baseline. Never
   * aggregated and never shown to the other partner.
   */
  const myEmphasis = privateEmphasis(
    couple.privateAssessments[partnerId],
    currentDayForMe,
    Math.min(6, Math.ceil(currentDayForMe / 5))
  );

  const myPause = couple.privatePauses[partnerId] ?? null;
  const pauseActive = Boolean(myPause && Date.parse(myPause.until) > Date.now());

  const reassessmentDue = REASSESSMENT_DAYS.filter(
    (d) => myDay > d && !couple.privateReassessments[partnerId][d]
  );

  const narrative = await getNarrative({
    cacheId: couple.id,
    sharedReport: progress.sharedReport,
    checkinCount: progress.checkinCount,
    stored: couple.narrativeCache,
    onGenerated: (key, value) => {
      const fresh = loadDb();
      const target = fresh.couples[couple.id];
      if (target) {
        target.narrativeCache = { key, narrative: value };
        saveDb(fresh);
      }
    },
  });

  res.json({
    coupleId: couple.id,
    inviteCode: couple.inviteCode,
    partnerId,
    partnerJoined: Boolean(couple.members[otherId]),
    partnerAssessed: Boolean(couple.privateAssessments[otherId]),

    /**
     * Pace. Deliberately coarse: "in sync or not", never the partner's exact
     * day, so the app does not hand either person a scoreboard.
     *
     * `sharedDay` and `aheadOfSharedProgress` used to ship here as well.
     * sharedDay is min(dayA, dayB), so a partner on day 18 reading
     * sharedDay: 6 knew exactly where the other one had stopped — the precise
     * thing this field set out not to expose. Neither was read by the UI. The
     * server still computes sharedDay internally; it just does not leave.
     */
    myDay,
    inSyncWithPartner: myDay === partnerDayValue,
    // When the next day opens, or null if it is open now.
    nextDayAvailableAt: nextDayAvailableAt(couple, partnerId),

    // ONLY this partner's own records:
    myAssessment: couple.privateAssessments[partnerId] || null,
    myProfile: couple.privateAssessments[partnerId]?.profile || null,
    myDailyReviews: couple.privateDailyReviews[partnerId],
    myWeeklyCheckins: couple.privateWeeklyCheckins[partnerId],
    myReassessments: couple.privateReassessments[partnerId],
    myHardDays: couple.privateHardDays[partnerId],
    myConversationLogs: couple.privateConversationLogs[partnerId],
    mySafety,
    safetyScreenDue,
    mySuitability,
    suitabilityDue,
    myEmphasis,
    reassessmentDue,
    completedAt: progress.completedAt,
    myPause: pauseActive ? myPause : null,

    /**
     * NO recovery code here. It used to ride along on every state read, which
     * put it in the client's localStorage cache and on the settings screen in
     * plain text, permanently. It is now fetched only when the user asks:
     * POST /api/me/recovery-code.
     */

    // Aggregated, zero-attribution shared report. No safety signal, and
    // narrowed so it does not spell out the other partner's exact day.
    sharedReport: {
      ...narrowSharedReportForPartner(progress.sharedReport, myDay),
      narrative,
    },
  });
});

/* ------------------------------------------------------- private writes */

app.post('/api/me/assessment', authenticate, (req, res) => {
  const { answers, profile, consentedAt } = req.body || {};
  if (!answers || typeof answers !== 'object') {
    return res.status(400).json({ error: 'Assessment answers are required' });
  }

  req.couple.privateAssessments[req.partnerId] = {
    answers,
    profile: profile && typeof profile === 'object' ? profile : null,
    consentedAt: consentedAt || new Date().toISOString(),
    submittedAt: new Date().toISOString(),
  };
  saveDb(req.db);
  res.json({ saved: true });
});

/**
 * Behavioural safety screen. Scored server-side and stored against this partner
 * only. The response carries the result back to the person who answered and to
 * nobody else.
 */
app.post('/api/me/safety-screen', authenticate, (req, res) => {
  const { answers, onDay } = req.body || {};
  if (!answers || typeof answers !== 'object') {
    return res.status(400).json({ error: 'Safety screen answers are required' });
  }

  const level = scoreScreen(answers);
  req.couple.privateSafetyScreens[req.partnerId].push({
    answers,
    level,
    onDay: Number(onDay) || 1,
    submittedAt: new Date().toISOString(),
  });
  saveDb(req.db);

  res.json({ saved: true, level, mySafety: evaluatePartnerSafety(req.couple.privateSafetyScreens[req.partnerId]) });
});

/**
 * "Not right now."
 *
 * Holds the safety screen back for SCREEN_DEFER_DAYS and lets the person into
 * the programme. Nothing is scored, nothing is stored about the questions
 * themselves, and the partner is not told — a deferral is not a disclosure.
 *
 * The screen was an unskippable gate before this. Someone sharing a device or
 * a room with the person the questions are about had no way through it, which
 * is precisely backwards.
 */
app.post('/api/me/safety-screen/defer', authenticate, (req, res) => {
  const { couple, partnerId } = req;
  const myDay = partnerDay(couple, partnerId);
  // Worked out here, not taken from the request: 0 is intake.
  const checkpoint = dueCheckpoint(myDay, couple.privateSafetyScreens[partnerId], SCREEN_DUE_DAYS);
  if (checkpoint === null) return res.json({ saved: true, deferredForDays: 0 });

  couple.privateSafetyDeferrals[partnerId].push({
    onDay: checkpoint,
    deferredOnDay: myDay,
    deferredAt: new Date().toISOString(),
  });
  saveDb(req.db);
  res.json({ saved: true, deferredForDays: SCREEN_DEFER_DAYS });
});

/**
 * Suitability screen. Scored server-side, stored against this partner only.
 * Advisory: the result is reported back to the person who answered and changes
 * nothing for the other partner.
 */
app.post('/api/me/suitability', authenticate, (req, res) => {
  const { answers } = req.body || {};
  if (!answers || typeof answers !== 'object') {
    return res.status(400).json({ error: 'Suitability answers are required' });
  }

  const verdict = scoreSuitability(answers);
  req.couple.privateSuitability[req.partnerId] = {
    answers,
    verdict,
    submittedAt: new Date().toISOString(),
  };
  saveDb(req.db);
  res.json({ saved: true, verdict });
});

/** Marks the support view as read so the interrupt stops firing automatically. */
app.post('/api/me/safety-screen/acknowledge', authenticate, (req, res) => {
  const screens = req.couple.privateSafetyScreens[req.partnerId];
  if (screens.length === 0) return res.status(400).json({ error: 'No screen to acknowledge' });
  const acknowledged = acknowledgeScreens(screens);
  req.couple.privateSafetyScreens[req.partnerId] = acknowledged;
  saveDb(req.db);
  res.json({ saved: true, mySafety: evaluatePartnerSafety(acknowledged) });
});

app.post('/api/me/day/:dayNumber/review', authenticate, (req, res) => {
  const day = Number(req.params.dayNumber);
  if (!Number.isInteger(day) || day < 1 || day > 30) {
    return res.status(400).json({ error: 'Invalid day number' });
  }
  const { dailyAnswer, practised, usefulness, privateReflection } = req.body || {};
  if (!practised || typeof usefulness !== 'number') {
    return res.status(400).json({ error: 'Practice status and usefulness rating are required' });
  }

  // Editing a day already completed is fine; starting the next one early is not.
  if (!req.couple.privateDailyReviews[req.partnerId][day]) {
    const availableAt = nextDayAvailableAt(req.couple, req.partnerId);
    if (availableAt) return tooSoon(res, availableAt);
  }

  req.couple.privateDailyReviews[req.partnerId][day] = {
    day,
    dailyAnswer: dailyAnswer || '',
    practised,
    usefulness,
    privateReflection: privateReflection || '',
    submittedAt: new Date().toISOString(),
  };
  saveDb(req.db);
  res.json({ saved: true, myDay: partnerDay(req.couple, req.partnerId) });
});

/**
 * "Today was hard." Advances the day without requiring the exercise, and is
 * never shown to the partner. Without this, a bad day forces the user to either
 * fabricate a review or abandon the programme.
 */
app.post('/api/me/day/:dayNumber/hard', authenticate, (req, res) => {
  const day = Number(req.params.dayNumber);
  if (!Number.isInteger(day) || day < 1 || day > 30) {
    return res.status(400).json({ error: 'Invalid day number' });
  }
  const { reason, note } = req.body || {};

  // Paced like a review: logging a hard day advances the day too.
  if (!req.couple.privateDailyReviews[req.partnerId][day]) {
    const availableAt = nextDayAvailableAt(req.couple, req.partnerId);
    if (availableAt) return tooSoon(res, availableAt);
  }

  req.couple.privateHardDays[req.partnerId][day] = {
    day,
    reason: reason || 'other',
    note: note || '',
    loggedAt: new Date().toISOString(),
  };
  // Counts as completed so the streak is not punished.
  req.couple.privateDailyReviews[req.partnerId][day] ??= {
    day,
    dailyAnswer: '',
    practised: 'hard_day',
    usefulness: 0,
    privateReflection: '',
    submittedAt: new Date().toISOString(),
  };
  saveDb(req.db);
  res.json({ saved: true, myDay: partnerDay(req.couple, req.partnerId) });
});

app.post('/api/me/reassessment/:dayNumber', authenticate, (req, res) => {
  const day = Number(req.params.dayNumber);
  if (!REASSESSMENT_DAYS.includes(day)) {
    return res.status(400).json({ error: 'Re-assessment is only taken on days 15 and 30' });
  }
  const { answers } = req.body || {};
  if (!answers || typeof answers !== 'object') {
    return res.status(400).json({ error: 'Re-assessment answers are required' });
  }

  req.couple.privateReassessments[req.partnerId][day] = {
    answers,
    submittedAt: new Date().toISOString(),
  };
  saveDb(req.db);
  res.json({ saved: true });
});

app.post('/api/me/weekly-checkin', authenticate, (req, res) => {
  const { label, dimensionRatings, holistic, privateNote } = req.body || {};
  if (!dimensionRatings || typeof dimensionRatings !== 'object') {
    return res.status(400).json({ error: 'Dimension ratings are required' });
  }

  req.couple.privateWeeklyCheckins[req.partnerId].push({
    id: uuidv4(),
    label: label || `Check-in ${new Date().toLocaleDateString()}`,
    dimensionRatings,
    holistic: holistic || null,
    privateNote: privateNote || '',
    submittedAt: new Date().toISOString(),
  });
  saveDb(req.db);
  res.json({ saved: true });
});

app.post('/api/me/conversation/:id/complete', authenticate, (req, res) => {
  const { id } = req.params;
  const { howItWent, privateNote } = req.body || {};
  req.couple.privateConversationLogs[req.partnerId][id] = {
    id,
    howItWent: howItWent || '',
    privateNote: privateNote || '',
    completedAt: new Date().toISOString(),
  };
  saveDb(req.db);
  res.json({ saved: true });
});

/** Pause. Private, non-punitive, not announced to the partner. */
app.post('/api/me/pause', authenticate, (req, res) => {
  const days = Number(req.body?.days);
  if (!Number.isInteger(days) || days < 1 || days > 60) {
    return res.status(400).json({ error: 'Pause length must be between 1 and 60 days' });
  }
  req.couple.privatePauses[req.partnerId] = {
    days,
    setAt: new Date().toISOString(),
    until: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
  };
  saveDb(req.db);
  res.json({ saved: true, myPause: req.couple.privatePauses[req.partnerId] });
});

app.post('/api/me/resume', authenticate, (req, res) => {
  delete req.couple.privatePauses[req.partnerId];
  saveDb(req.db);
  res.json({ saved: true, myPause: null });
});

/**
 * Start a fresh 30-day renewal cycle for this partner after completing Day 30.
 */
app.post('/api/me/cycle/new', authenticate, (req, res) => {
  const { couple, partnerId } = req;
  couple.completedCycles ??= { A: 0, B: 0 };
  couple.completedCycles[partnerId] = (couple.completedCycles[partnerId] || 0) + 1;
  couple.privateDailyReviews[partnerId] = {};
  couple.privateHardDays[partnerId] = {};
  delete couple.privatePauses[partnerId];
  saveDb(req.db);
  res.json({ started: true, cycle: couple.completedCycles[partnerId] + 1 });
});

/**
 * Erase this partner's own data.
 *
 * Scoped to the requesting partner only. One person cannot delete the other's
 * records — each partner owns their own, and the shared report simply becomes
 * un-ready without them. The couple record itself is removed once neither
 * partner has any data left.
 *
 * The cached narrative goes too: it was derived from both partners' figures.
 */
app.delete('/api/me/data', authenticate, (req, res) => {
  const { couple, partnerId } = req;
  const otherId = partnerId === 'A' ? 'B' : 'A';

  delete couple.privateAssessments[partnerId];
  couple.privateDailyReviews[partnerId] = {};
  couple.privateWeeklyCheckins[partnerId] = [];
  couple.privateSafetyScreens[partnerId] = [];
  couple.privateSafetyDeferrals[partnerId] = [];
  couple.privateReassessments[partnerId] = {};
  couple.privateHardDays[partnerId] = {};
  couple.privateConversationLogs[partnerId] = {};
  delete couple.privateSuitability[partnerId];
  delete couple.privatePauses[partnerId];
  delete couple.recoveryCodes[partnerId];
  delete couple.narrativeCache;

  // Invalidate every session belonging to this partner.
  for (const [token, session] of Object.entries(req.db.tokens)) {
    if (session.coupleId === couple.id && session.partnerId === partnerId) {
      delete req.db.tokens[token];
    }
  }

  const otherHasData =
    Boolean(couple.privateAssessments[otherId]) ||
    Object.keys(couple.privateDailyReviews[otherId] || {}).length > 0 ||
    (couple.privateSafetyScreens[otherId] || []).length > 0;
  const otherHasSession = Object.values(req.db.tokens).some(
    (t) => t.coupleId === couple.id && t.partnerId === otherId
  );

  let coupleRemoved = false;
  if (!otherHasData && !otherHasSession) {
    delete req.db.couples[couple.id];
    coupleRemoved = true;
  }

  saveDb(req.db);
  res.json({ deleted: true, coupleRemoved });
});

/**
 * Reveals this partner's recovery code, on request only.
 *
 * A POST rather than a GET because it is an action the user takes knowingly,
 * and because it must not be something a cached GET or a prefetch can surface
 * onto the screen on its own. One is generated on first ask, so an existing
 * room gets one without a migration.
 */
app.post('/api/me/recovery-code', authenticate, (req, res) => {
  const { couple, partnerId } = req;
  couple.recoveryCodes[partnerId] ??= generateRecoveryCode();
  saveDb(req.db);
  res.json({ recoveryCode: couple.recoveryCodes[partnerId] });
});

/**
 * Replaces it. For the case the whole design exists to answer: the code has
 * been seen by someone it was not meant for.
 */
app.post('/api/me/recovery-code/rotate', authenticate, (req, res) => {
  const { couple, partnerId } = req;
  couple.recoveryCodes[partnerId] = generateRecoveryCode();
  saveDb(req.db);
  res.json({ recoveryCode: couple.recoveryCodes[partnerId], rotated: true });
});

/** Quick exit: invalidate this session server-side as well as in the browser. */
app.post('/api/me/session/end', authenticate, (req, res) => {
  delete req.db.tokens[req.token];
  saveDb(req.db);
  res.json({ ended: true });
});

// Clear temp files a previous crash left behind mid-write.
sweepTempFiles();

app.listen(PORT, () => {
  console.log(`Privacy server listening on http://localhost:${PORT}`);
  console.log(
    isNarratorEnabled()
      ? `Report narrator: enabled (${process.env.GEMINI_MODEL || DEFAULT_MODEL})`
      : 'Report narrator: disabled (no GEMINI_API_KEY) — using deterministic copy'
  );
});

export { partnerDay, computeCoupleProgress, SAFETY_LEVELS };
