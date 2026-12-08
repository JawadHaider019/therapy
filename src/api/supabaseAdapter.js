import { createClient } from '@supabase/supabase-js';
import { evaluatePartnerSafety, scoreScreen } from '../../server/safetyEngine.js';
import { generateSharedReport } from '../../server/privacyEngine.js';
import { privateEmphasis } from '../../server/personalization.js';
import { SCREEN_DUE_DAYS } from '../data/safety.js';

const REASSESSMENT_DAYS = [15, 30];

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

let client = null;
function getSupabase() {
  if (!client) {
    if (!url || !anonKey) {
      throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY');
    }
    client = createClient(url, anonKey);
  }
  return client;
}

async function ensureUser() {
  const sb = getSupabase();
  const { data: sessionData } = await sb.auth.getSession();
  if (sessionData?.session?.user) return sessionData.session.user;
  const { data, error } = await sb.auth.signInAnonymously();
  if (error) throw new Error(error.message);
  return data.user;
}

function generateInviteCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

async function getExtras(coupleId, userId) {
  const sb = getSupabase();
  const { data } = await sb
    .from('private_extras')
    .select('*')
    .eq('couple_id', coupleId)
    .eq('user_id', userId)
    .maybeSingle();
  return (
    data || {
      couple_id: coupleId,
      user_id: userId,
      profile: null,
      suitability: null,
      safety_screens: [],
      reassessments: {},
      hard_days: {},
      conversation_logs: {},
      pause: null,
      completed_cycles: 0,
    }
  );
}

async function patchExtras(coupleId, patch) {
  const sb = getSupabase();
  const user = await ensureUser();
  const current = await getExtras(coupleId, user.id);
  const next = {
    ...current,
    ...patch,
    couple_id: coupleId,
    user_id: user.id,
    updated_at: new Date().toISOString(),
  };
  const { error } = await sb.from('private_extras').upsert(next);
  if (error) throw new Error(error.message);
  return next;
}

async function fetchAiNarrative(coupleId, sharedReport, checkinCount) {
  if (!sharedReport?.ready || sharedReport?.safetyMode) return null;
  try {
    const res = await fetch('/api/narrator', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coupleId, sharedReport, checkinCount }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.narrative || null;
  } catch {
    return null;
  }
}

export const supabaseAdapter = {
  async createCouple() {
    const sb = getSupabase();
    const user = await ensureUser();
    const inviteCode = generateInviteCode();

    const { data: couple, error: cErr } = await sb
      .from('couples')
      .insert({ invite_code: inviteCode })
      .select()
      .single();
    if (cErr) throw new Error(cErr.message);

    const { error: mErr } = await sb
      .from('couple_members')
      .insert({ couple_id: couple.id, user_id: user.id, role: 'A' });
    if (mErr) throw new Error(mErr.message);

    return { token: couple.id, partnerId: 'A', inviteCode, coupleId: couple.id };
  },

  async joinCouple(inviteCode) {
    const sb = getSupabase();
    const user = await ensureUser();
    const raw = inviteCode.trim();
    const joinMatch = raw.match(/[?&]join=([A-Za-z0-9]+)/i);
    const code = (joinMatch ? joinMatch[1] : raw).replace(/[^A-Za-z0-9-]/g, '').toUpperCase();

    if (code.startsWith('TH-')) {
      throw new Error(
        'That is a private Recovery Code (TH-...). Use "Restore session with recovery key" instead, or ask your partner for their 6-character Invite Code.'
      );
    }

    const { data: couple, error: fErr } = await sb
      .from('couples')
      .select('*')
      .eq('invite_code', code)
      .single();
    if (fErr || !couple) throw new Error('Invite code not found. Check the 6-character code and make sure both partners are on the same site.');

    // If this browser is already a member of this couple, re-enter cleanly
    const { data: existing } = await sb
      .from('couple_members')
      .select('role')
      .eq('couple_id', couple.id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (existing) {
      return { token: couple.id, partnerId: existing.role, inviteCode: code, coupleId: couple.id };
    }

    const { error: mErr } = await sb
      .from('couple_members')
      .insert({ couple_id: couple.id, user_id: user.id, role: 'B' });
    if (mErr) {
      if (/duplicate|unique/i.test(mErr.message)) {
        throw new Error('Both partner seats are already filled for this invite code.');
      }
      throw new Error(mErr.message);
    }

    return { token: couple.id, partnerId: 'B', inviteCode: code, coupleId: couple.id };
  },

  async getState(coupleId) {
    const sb = getSupabase();
    const user = await ensureUser();

    const [
      { data: member },
      { data: couple },
      { data: members },
      { data: myAssess },
      { data: myReviews },
      { data: myCheckins },
      { data: shared },
      { data: myRecoveryCode },
      extras,
    ] = await Promise.all([
      sb.from('couple_members').select('role').eq('couple_id', coupleId).eq('user_id', user.id).single(),
      sb.from('couples').select('*').eq('id', coupleId).single(),
      sb.from('couple_members').select('role').eq('couple_id', coupleId),
      sb.from('private_assessments').select('*').eq('couple_id', coupleId).eq('user_id', user.id).maybeSingle(),
      sb.from('private_daily_reviews').select('*').eq('couple_id', coupleId).eq('user_id', user.id),
      sb.from('private_weekly_checkins').select('*').eq('couple_id', coupleId).eq('user_id', user.id),
      sb.from('shared_reports').select('*').eq('couple_id', coupleId).maybeSingle(),
      sb.rpc('get_my_recovery_code', { p_couple_id: coupleId }),
      getExtras(coupleId, user.id),
    ]);

    const reviewsMap = {};
    for (const r of myReviews || []) {
      reviewsMap[r.day_number] = {
        day: r.day_number,
        dailyAnswer: r.daily_answer,
        practised: r.practised,
        usefulness: r.usefulness,
        privateReflection: r.private_reflection,
        submittedAt: r.submitted_at,
      };
    }

    let myDay = 1;
    for (let d = 1; d <= 30; d++) {
      if (reviewsMap[d]) {
        if (d === 1 && !shared?.daily_mutual_advice?.['1']) break;
        myDay = d + 1;
      } else {
        break;
      }
    }

    const mySafety = evaluatePartnerSafety(extras.safety_screens || []);
    const screenDaysDone = new Set((extras.safety_screens || []).map((s) => s.onDay));
    const safetyScreenDue =
      Boolean(myAssess) &&
      SCREEN_DUE_DAYS.some((d) => myDay >= d && !screenDaysDone.has(d));
    const suitabilityDue = Boolean(myAssess) && !extras.suitability;
    const reassessmentDue = REASSESSMENT_DAYS.filter(
      (d) => myDay > d && !extras.reassessments?.[d]
    );

    const baseShared = shared?.ready
      ? {
          ready: true,
          unlockedDay: myDay,
          beginningScores: shared.beginning_scores,
          currentScores: shared.current_scores,
          currentScoresMeasured: Boolean(shared.current_scores_measured),
          measurementSource: shared.measurement_source || 'none',
          practiceLevel: shared.practice_level || 'none',
          focusDimensionKeys: shared.focus_dimension_keys || [],
          focusAreas: shared.focus_areas || [],
          sharedInsights: shared.shared_insights || [],
          recommendedAction: shared.recommended_action,
          customPlan: shared.custom_plan,
          dailyMutualAdvice: shared.daily_mutual_advice || {},
          holisticStatus: shared.holistic_status,
          finalRecommendations: shared.final_recommendations || [],
        }
      : generateSharedReport({ assessments: myAssess ? [{ answers: myAssess.answers }] : [] });

    const narrative = await fetchAiNarrative(
      coupleId,
      baseShared,
      (myCheckins || []).length
    );

    const myPause =
      extras.pause && Date.parse(extras.pause.until) > Date.now() ? extras.pause : null;

    return {
      coupleId,
      inviteCode: couple?.invite_code || '',
      partnerId: member?.role || 'A',
      partnerJoined: (members || []).length >= 2,
      partnerAssessed: Boolean(shared?.ready),
      myDay,
      inSyncWithPartner: false,
      myAssessment: myAssess ? { answers: myAssess.answers } : null,
      myProfile: extras.profile || null,
      myDailyReviews: reviewsMap,
      myWeeklyCheckins: myCheckins || [],
      myReassessments: extras.reassessments || {},
      myHardDays: extras.hard_days || {},
      myConversationLogs: extras.conversation_logs || {},
      mySafety,
      safetyScreenDue,
      mySuitability: extras.suitability || null,
      suitabilityDue,
      myEmphasis: myAssess
        ? privateEmphasis({ answers: myAssess.answers }, Math.min(myDay, 30), Math.min(6, Math.ceil(myDay / 5)))
        : null,
      reassessmentDue,
      myPause,
      myRecoveryCode: myRecoveryCode || coupleId,
      sharedReport: { ...baseShared, narrative },
    };
  },

  async restoreSession(recoveryCode) {
    const code = recoveryCode.trim().toUpperCase();
    if (code.length <= 8 && !code.startsWith('TH-')) {
      throw new Error(
        'That looks like a 6-character Partner Invite Code. Use "Join Partner with Code" instead.'
      );
    }
    const sb = getSupabase();
    await ensureUser();
    const { data, error } = await sb.rpc('restore_session_by_code', {
      p_recovery_code: code,
    });
    if (error || !data?.coupleId) {
      throw new Error(error?.message || 'Recovery code not found');
    }
    return {
      token: data.coupleId,
      partnerId: data.partnerId,
      inviteCode: data.inviteCode,
      coupleId: data.coupleId,
    };
  },

  async submitAssessment(coupleId, payload) {
    const sb = getSupabase();
    const user = await ensureUser();
    const { error } = await sb.from('private_assessments').upsert({
      couple_id: coupleId,
      user_id: user.id,
      answers: payload.answers,
    });
    if (error) throw new Error(error.message);
    if (payload.profile) {
      await patchExtras(coupleId, { profile: payload.profile });
    }
    await sb.rpc('sync_shared_report', { p_couple_id: coupleId });
    return { saved: true };
  },

  async submitSuitability(coupleId, payload) {
    await patchExtras(coupleId, {
      suitability: { ...payload, submittedAt: new Date().toISOString() },
    });
    return { saved: true };
  },

  async submitSafetyScreen(coupleId, payload) {
    const sb = getSupabase();
    const user = await ensureUser();
    const current = await getExtras(coupleId, user.id);
    const level = scoreScreen(payload.answers);
    const screens = [
      ...(current.safety_screens || []),
      {
        onDay: payload.onDay || 1,
        answers: payload.answers,
        level,
        acknowledged: false,
        submittedAt: new Date().toISOString(),
      },
    ];
    await patchExtras(coupleId, { safety_screens: screens });
    return { saved: true, level };
  },

  async acknowledgeSafety(coupleId) {
    const sb = getSupabase();
    const user = await ensureUser();
    const current = await getExtras(coupleId, user.id);
    const screens = (current.safety_screens || []).map((s) => ({ ...s, acknowledged: true }));
    await patchExtras(coupleId, { safety_screens: screens });
    return { acknowledged: true };
  },

  async submitReassessment(coupleId, day, payload) {
    const sb = getSupabase();
    const user = await ensureUser();
    const current = await getExtras(coupleId, user.id);
    await patchExtras(coupleId, {
      reassessments: {
        ...(current.reassessments || {}),
        [day]: { answers: payload.answers, onDay: day, submittedAt: new Date().toISOString() },
      },
    });
    return { saved: true };
  },

  async submitDailyReview(coupleId, dayNumber, payload) {
    const sb = getSupabase();
    const user = await ensureUser();
    const { error } = await sb.from('private_daily_reviews').upsert({
      couple_id: coupleId,
      user_id: user.id,
      day_number: dayNumber,
      daily_answer: payload.dailyAnswer || '',
      practised: payload.practised,
      usefulness: payload.usefulness,
      private_reflection: payload.privateReflection || '',
    });
    if (error) throw new Error(error.message);
    await sb.rpc('sync_shared_report', { p_couple_id: coupleId });
    return { saved: true };
  },

  async logHardDay(coupleId, dayNumber, payload) {
    const sb = getSupabase();
    const user = await ensureUser();
    const current = await getExtras(coupleId, user.id);
    await patchExtras(coupleId, {
      hard_days: {
        ...(current.hard_days || {}),
        [dayNumber]: { ...payload, submittedAt: new Date().toISOString() },
      },
    });
    return this.submitDailyReview(coupleId, dayNumber, {
      practised: 'not_yet',
      usefulness: 3,
      privateReflection: payload.note || '',
    });
  },

  async submitWeeklyCheckin(coupleId, payload) {
    const sb = getSupabase();
    const user = await ensureUser();
    const { error } = await sb.from('private_weekly_checkins').insert({
      couple_id: coupleId,
      user_id: user.id,
      label: payload.label || 'Weekly Check-in',
      dimension_ratings: payload.dimensionRatings,
      holistic: payload.holistic,
      private_note: payload.privateNote || '',
    });
    if (error) throw new Error(error.message);
    await sb.rpc('sync_shared_report', { p_couple_id: coupleId });
    return { saved: true };
  },

  async completeConversation(coupleId, id, payload) {
    const sb = getSupabase();
    const user = await ensureUser();
    const current = await getExtras(coupleId, user.id);
    await patchExtras(coupleId, {
      conversation_logs: {
        ...(current.conversation_logs || {}),
        [id]: { ...payload, completedAt: new Date().toISOString() },
      },
    });
    return { saved: true };
  },

  async pause(coupleId, days) {
    await patchExtras(coupleId, {
      pause: {
        days,
        setAt: new Date().toISOString(),
        until: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
      },
    });
    return { saved: true };
  },

  async resume(coupleId) {
    await patchExtras(coupleId, { pause: null });
    return { saved: true };
  },

  async startNewCycle(coupleId) {
    const sb = getSupabase();
    const user = await ensureUser();
    const current = await getExtras(coupleId, user.id);
    await sb
      .from('private_daily_reviews')
      .delete()
      .eq('couple_id', coupleId)
      .eq('user_id', user.id);
    await patchExtras(coupleId, {
      completed_cycles: (current.completed_cycles || 0) + 1,
      hard_days: {},
      pause: null,
    });
    return { started: true };
  },

  async endSession() {
    const sb = getSupabase();
    await sb.auth.signOut().catch(() => {});
    return { ended: true };
  },

  async deleteMyData(coupleId) {
    const sb = getSupabase();
    await sb.rpc('delete_my_couple_data', { p_couple_id: coupleId });
    await sb.auth.signOut().catch(() => {});
    return { deleted: true };
  },
};
