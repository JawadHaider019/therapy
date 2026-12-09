import { supabaseAdapter } from './supabaseAdapter';

const API_BASE = '/api';
const USE_SUPABASE = import.meta.env.VITE_USE_SUPABASE === 'true';

async function request(path, options = {}, token = null) {
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

const post = (path, token, body) =>
  request(path, { method: 'POST', body: JSON.stringify(body ?? {}) }, token);

const localApi = {
  createCouple: () => request('/couples/create', { method: 'POST' }),
  joinCouple: (inviteCode) =>
    request('/couples/join', { method: 'POST', body: JSON.stringify({ inviteCode }) }),
  setupDemo: () => request('/demo/setup', { method: 'POST' }),

  getState: (token) => request('/me/state', { method: 'GET' }, token),

  /**
   * Trades a recovery code for a NEW session token. It used to send the
   * recovery code as the Bearer token, because the two were the same string —
   * which is exactly what made the recovery code impossible to rotate.
   */
  restoreSession: (recoveryCode) =>
    request('/couples/restore', {
      method: 'POST',
      body: JSON.stringify({ recoveryCode: String(recoveryCode).trim() }),
    }),

  revealRecoveryCode: (token) => post('/me/recovery-code', token),
  rotateRecoveryCode: (token) => post('/me/recovery-code/rotate', token),

  submitAssessment: (token, payload) => post('/me/assessment', token, payload),
  submitSuitability: (token, payload) => post('/me/suitability', token, payload),
  submitSafetyScreen: (token, payload) => post('/me/safety-screen', token, payload),
  acknowledgeSafety: (token) => post('/me/safety-screen/acknowledge', token),
  deferSafetyScreen: (token) => post('/me/safety-screen/defer', token),
  submitReassessment: (token, day, payload) => post(`/me/reassessment/${day}`, token, payload),
  submitDailyReview: (token, dayNumber, payload) =>
    post(`/me/day/${dayNumber}/review`, token, payload),
  logHardDay: (token, dayNumber, payload) => post(`/me/day/${dayNumber}/hard`, token, payload),
  submitWeeklyCheckin: (token, payload) => post('/me/weekly-checkin', token, payload),
  completeConversation: (token, id, payload) =>
    post(`/me/conversation/${id}/complete`, token, payload),
  pause: (token, days) => post('/me/pause', token, { days }),
  resume: (token) => post('/me/resume', token),
  startNewCycle: (token) => post('/me/cycle/new', token),
  /**
   * Quick exit calls this and does NOT wait for it. `keepalive` lets the
   * request outlive the page, so the session is still invalidated server-side
   * even though the browser is already leaving. Nothing is read from the
   * response; failing to reach the server must not keep anyone on the page.
   */
  endSession: (token) =>
    fetch(`${API_BASE}/me/session/end`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: '{}',
    }),
  deleteMyData: (token) => request('/me/data', { method: 'DELETE' }, token),
};

export const api = USE_SUPABASE ? { ...localApi, ...supabaseAdapter } : localApi;
