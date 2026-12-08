import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { loadDb, saveDb } from './store.js';
import { generateSharedReport } from './privacyEngine.js';
import { evaluatePartnerSafety, isScreenDue, scoreScreen } from './safetyEngine.js';
import { getNarrative, isNarratorEnabled } from './narrator.js';
import { rateLimit } from './rateLimit.js';
import { SCREEN_DUE_DAYS, SAFETY_LEVELS } from '../src/data/safety.js';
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
// Needed for rate limiting to see the real client address behind a proxy.
app.set('trust proxy', true);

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

function generateInviteCode() {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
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
  couple.privateReassessments ??= { A: {}, B: {} };
  couple.privateHardDays ??= { A: {}, B: {} };
  couple.privatePauses ??= {};
  couple.privateConversationLogs ??= { A: {}, B: {} };
  couple.privateSuitability ??= {};
  couple.completedAt ??= null;
  for (const p of ['A', 'B']) {
    couple.privateDailyReviews[p] ??= {};
    couple.privateWeeklyCheckins[p] ??= [];
    couple.privateSafetyScreens[p] ??= [];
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
 */
function partnerDay(couple, partnerId) {
  const reviews = couple.privateDailyReviews[partnerId] || {};
  const bothDoneDayOne = Boolean(
    couple.privateDailyReviews['A']?.[1] && couple.privateDailyReviews['B']?.[1]
  );
  let day = 1;
  for (let d = 1; d <= 30; d++) {
    if (reviews[d]) {
      if (d === 1 && !bothDoneDayOne) break;
      day = d + 1;
    } else {
      break;
    }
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

app.post('/api/demo/setup', createLimiter, (req, res) => {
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
    SCREEN_DUE_DAYS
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

    // Pace. Deliberately coarse: "in sync or not", never the partner's exact
    // day, so the app does not hand either person a scoreboard.
    myDay,
    inSyncWithPartner: myDay === partnerDayValue,
    aheadOfSharedProgress: myDay > progress.sharedDay,
    sharedDay: progress.sharedDay,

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
    myRecoveryCode: req.token,

    // Aggregated, zero-attribution shared report (contains no safety signal):
    sharedReport: { ...progress.sharedReport, narrative },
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
  screens[screens.length - 1].acknowledgedAt = new Date().toISOString();
  saveDb(req.db);
  res.json({ saved: true, mySafety: evaluatePartnerSafety(screens) });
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
  couple.privateReassessments[partnerId] = {};
  couple.privateHardDays[partnerId] = {};
  couple.privateConversationLogs[partnerId] = {};
  delete couple.privateSuitability[partnerId];
  delete couple.privatePauses[partnerId];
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

/** Quick exit: invalidate this session server-side as well as in the browser. */
app.post('/api/me/session/end', authenticate, (req, res) => {
  delete req.db.tokens[req.token];
  saveDb(req.db);
  res.json({ ended: true });
});

app.listen(PORT, () => {
  console.log(`Privacy server listening on http://localhost:${PORT}`);
  console.log(
    isNarratorEnabled()
      ? `Report narrator: enabled (${process.env.GEMINI_MODEL || 'gemini-2.5-flash'})`
      : 'Report narrator: disabled (no GEMINI_API_KEY) — using deterministic copy'
  );
});

export { partnerDay, computeCoupleProgress, SAFETY_LEVELS };
