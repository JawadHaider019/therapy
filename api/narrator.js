import { getNarrative, isNarratorEnabled } from '../server/narrator.js';

/**
 * Vercel Serverless Function: POST /api/narrator
 *
 * Turns the anonymous, non-attributing sharedReport into prose. The payload it
 * receives carries no names, no identifiers and no free text — see buildFacts()
 * in server/narrator.js, which allow-lists what reaches Gemini.
 *
 * AUTHENTICATION. This endpoint used to accept any request from anyone: no
 * token, no limit, just a body. Deployed, that is an open proxy to the
 * project's Gemini key — somebody else's model calls on this project's bill,
 * and nothing to point at but the invoice. It now requires the caller's
 * Supabase session, and requires them to be a member of the couple they name.
 */

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(
  /\/$/,
  ''
);
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

const AUTH_TIMEOUT_MS = 5000;

/**
 * Per-user call ceiling.
 *
 * LIMITATION, stated rather than hidden: this counter lives in one serverless
 * instance's memory, so the effective limit multiplies by however many
 * instances are warm, and resets when they recycle. It is a brake on a single
 * caller hammering the endpoint, not a budget. The real protection is that the
 * narrative is cached per stage, so an honest client makes roughly eight calls
 * per couple across all thirty days.
 */
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const calls = new Map();

function overLimit(userId) {
  const now = Date.now();
  const bucket = calls.get(userId);
  if (!bucket || now > bucket.resetAt) {
    calls.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  if (calls.size > 5000) {
    for (const [id, b] of calls) if (now > b.resetAt) calls.delete(id);
  }
  return bucket.count > MAX_PER_WINDOW;
}

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AUTH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** The access token of the calling user, or null. */
async function authenticate(req) {
  const header = req.headers?.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;

  const res = await fetchWithTimeout(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY },
  });
  if (!res.ok) return null;
  const user = await res.json().catch(() => null);
  return user?.id ? { id: user.id, token } : null;
}

/**
 * Whether this user belongs to this couple, asked under their own session so
 * row-level security answers it. Without the check, any signed-in account
 * could overwrite another couple's cached narrative with prose generated from
 * figures it made up.
 */
async function isMember(user, coupleId) {
  const url =
    `${SUPABASE_URL}/rest/v1/couple_members` +
    `?couple_id=eq.${encodeURIComponent(coupleId)}&select=role&limit=1`;
  const res = await fetchWithTimeout(url, {
    headers: { Authorization: `Bearer ${user.token}`, apikey: SUPABASE_ANON_KEY },
  });
  if (!res.ok) return false;
  const rows = await res.json().catch(() => null);
  return Array.isArray(rows) && rows.length > 0;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!isNarratorEnabled()) {
    return res.status(200).json({ narrative: null, enabled: false });
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    console.warn('[api/narrator] SUPABASE_URL / SUPABASE_ANON_KEY are not set; refusing.');
    return res.status(503).json({ error: 'Narrator is not configured' });
  }

  try {
    const user = await authenticate(req);
    if (!user) return res.status(401).json({ error: 'Sign in required' });
    if (overLimit(user.id)) {
      res.setHeader('Retry-After', '3600');
      return res.status(429).json({ error: 'Too many narrative requests' });
    }

    const { coupleId, sharedReport, checkinCount = 0 } = req.body || {};
    if (!sharedReport || !sharedReport.ready) {
      return res.status(200).json({ narrative: null, enabled: true });
    }
    if (!coupleId || typeof coupleId !== 'string') {
      return res.status(400).json({ error: 'coupleId is required' });
    }
    if (!(await isMember(user, coupleId))) {
      return res.status(403).json({ error: 'Not a member of this couple' });
    }

    const narrative = await getNarrative({
      cacheId: coupleId,
      sharedReport,
      checkinCount: Number(checkinCount) || 0,
    });

    return res.status(200).json({ narrative, enabled: true });
  } catch (err) {
    console.warn('[api/narrator] error:', err?.message);
    // The report is complete without prose: fall back rather than fail.
    return res.status(200).json({ narrative: null, enabled: true });
  }
}
