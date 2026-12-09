import { createClient } from '@supabase/supabase-js';
import {
  acknowledgeScreens,
  dueCheckpoint,
  evaluatePartnerSafety,
  isScreenDue,
  scoreScreen,
} from '../../server/safetyEngine.js';
import {
  dailyMutualAdviceForDays,
  generateSharedReport,
  narrowSharedReportForPartner,
} from '../../server/privacyEngine.js';
import { privateEmphasis } from '../../server/personalization.js';
import { SCREEN_DUE_DAYS, SCREEN_DEFER_DAYS } from '../data/safety.js';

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

/** Consecutive completed days, plus one. Mirrors partnerDay() in server/index.js. */
function dayFromReviewDays(dayNumbers = []) {
  const done = new Set(dayNumbers.map(Number));
  let day = 1;
  for (let d = 1; d <= 30; d++) {
    if (!done.has(d)) break;
    day = d + 1;
  }
  return Math.min(day, 31);
}

async function myDayFor(coupleId, userId) {
  const sb = getSupabase();
  const { data } = await sb
    .from('private_daily_reviews')
    .select('day_number')
    .eq('couple_id', coupleId)
    .eq('user_id', userId);
  return dayFromReviewDays((data || []).map((r) => r.day_number));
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
      safety_deferrals: [],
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
  // No safety condition here: the shared report has no safety field to read.
  // Safety copy is fixed, reviewed text and is never generated -- see
  // invariant 3 in server/narrator.js.
  if (!sharedReport?.ready) return null;
  try {
    // The endpoint requires a session and checks membership of this couple, so
    // it cannot be used as an open proxy to the project's Gemini key.
    const sb = getSupabase();
    const { data: sessionData } = await sb.auth.getSession();
    const accessToken = sessionData?.session?.access_token;
    if (!accessToken) return null;

    const res = await fetch('/api/narrator', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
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
  /**
   * Creates the room inside Postgres. The client has no insert rights on
   * couples or couple_members, and does not choose the invite code: see
   * public.create_couple() and generate_invite_code() in
   * supabase/schema_serverless.sql.
   */
  async createCouple() {
    const sb = getSupabase();
    await ensureUser();

    const { data, error } = await sb.rpc('create_couple');
    if (error) throw new Error(error.message);
    if (!data?.coupleId) throw new Error('Could not create a private room. Please try again.');

    return {
      token: data.coupleId,
      partnerId: data.partnerId,
      inviteCode: data.inviteCode,
      coupleId: data.coupleId,
    };
  },

  /**
   * Joins by code through public.join_couple_by_code(), which does the lookup,
   * the membership check and the seat insert in one place. The client cannot
   * read the couples table, so it cannot enumerate codes.
   */
  async joinCouple(inviteCode) {
    const sb = getSupabase();
    await ensureUser();
    const raw = String(inviteCode || '').trim();
    const joinMatch = raw.match(/[?&]join=([A-Za-z0-9]+)/i);
    const code = (joinMatch ? joinMatch[1] : raw).replace(/[^A-Za-z0-9-]/g, '').toUpperCase();

    if (code.startsWith('TH-')) {
      throw new Error(
        'That is a private Recovery Code (TH-...). Use “Restore session with recovery key” instead, or ask your partner for their Invite Code.'
      );
    }

    const { data, error } = await sb.rpc('join_couple_by_code', { p_invite_code: code });
    if (error) {
      if (/not found/i.test(error.message)) {
        throw new Error(
          'Invite code not found. Check the code and make sure both partners are on the same site.'
        );
      }
      throw new Error(error.message);
    }
    if (!data?.coupleId) throw new Error('Invite code not found.');

    return {
      token: data.coupleId,
      partnerId: data.partnerId,
      inviteCode: data.inviteCode,
      coupleId: data.coupleId,
    };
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
      { data: inSync },
      { data: nextDayAt },
      extras,
    ] = await Promise.all([
      sb.from('couple_members').select('role').eq('couple_id', coupleId).eq('user_id', user.id).single(),
      sb.from('couples').select('*').eq('id', coupleId).single(),
      sb.from('couple_members').select('role').eq('couple_id', coupleId),
      sb.from('private_assessments').select('*').eq('couple_id', coupleId).eq('user_id', user.id).maybeSingle(),
      sb.from('private_daily_reviews').select('*').eq('couple_id', coupleId).eq('user_id', user.id),
      sb.from('private_weekly_checkins').select('*').eq('couple_id', coupleId).eq('user_id', user.id),
      sb.from('shared_reports').select('*').eq('couple_id', coupleId).maybeSingle(),
      // A boolean, computed in Postgres. Neither partner's day number leaves.
      sb.rpc('partner_in_sync', { p_couple_id: coupleId }),
      sb.rpc('next_day_available_at', { p_couple_id: coupleId }),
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

    // No day-1 mutual gate: whoever finished first used to sit at "day 1
    // complete, come back later" until the other caught up. Progress is per
    // partner. Only the day-1 shared advice card waits for both.
    const myDay = dayFromReviewDays(Object.keys(reviewsMap));

    const mySafety = evaluatePartnerSafety(extras.safety_screens || []);
    /**
     * Uses the shared engine rather than its own rule. The rule it had here —
     * SCREEN_DUE_DAYS.some((d) => myDay >= d && !done.has(d)) — is false on
     * day 1 for somebody with no screens at all, because the earliest due day
     * is 10. The intake safety screen, the one that routes a person to support
     * before the programme starts, never appeared on this backend.
     */
    const safetyScreenDue =
      Boolean(myAssess) &&
      isScreenDue(myDay, extras.safety_screens || [], SCREEN_DUE_DAYS, {
        deferrals: extras.safety_deferrals || [],
        deferDays: SCREEN_DEFER_DAYS,
      });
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
          // Rendered here from the day list the RPC stored, with the same
          // function the Express backend uses.
          dailyMutualAdvice: dailyMutualAdviceForDays(
            shared.mutual_days || [],
            shared.focus_dimension_keys || []
          ),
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
      inSyncWithPartner: Boolean(inSync),
      nextDayAvailableAt: nextDayAt || null,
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
      // NO recovery code here: it is a credential, not state. Reading it on
      // every load put it in localStorage and on screen permanently. Fetch it
      // deliberately with revealRecoveryCode().
      // Narrowed on the way out for the same reason the Express path does it:
      // a per-day advice map keyed by every mutually completed day spells out
      // where the other partner stopped. Today sync_shared_report() only
      // writes day 1, so this is a guard on a hole that is not open yet.
      sharedReport: { ...narrowSharedReportForPartner(baseShared, myDay), narrative },
    };
  },

  /** Reveals this partner's recovery code, on request only. */
  async revealRecoveryCode(coupleId) {
    const sb = getSupabase();
    await ensureUser();
    const { data, error } = await sb.rpc('get_my_recovery_code', { p_couple_id: coupleId });
    if (error) throw new Error(error.message);
    return { recoveryCode: data };
  },

  /** Replaces it, for when it has been seen by someone it was not meant for. */
  async rotateRecoveryCode(coupleId) {
    const sb = getSupabase();
    await ensureUser();
    const { data, error } = await sb.rpc('rotate_my_recovery_code', { p_couple_id: coupleId });
    if (error) throw new Error(error.message);
    return { recoveryCode: data, rotated: true };
  },

  async restoreSession(recoveryCode) {
    const code = recoveryCode.trim().toUpperCase();
    // Recovery codes are prefixed TH-; invite codes are not, and are shorter.
    if (!code.startsWith('TH-')) {
      throw new Error(
        'That looks like a Partner Invite Code. Use "Join Partner with Code" instead.'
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
        acknowledgedAt: null,
        submittedAt: new Date().toISOString(),
      },
    ];
    await patchExtras(coupleId, { safety_screens: screens });
    return { saved: true, level };
  },

  /**
   * Marks the support view as read so the automatic interrupt stops firing.
   * The transformation lives in server/safetyEngine.js so this path and the
   * Express one cannot drift on the field name again -- they already had.
   */
  /**
   * "Not right now." Holds the screen back for SCREEN_DEFER_DAYS without
   * scoring anything or telling the partner.
   */
  async deferSafetyScreen(coupleId) {
    const user = await ensureUser();
    const current = await getExtras(coupleId, user.id);
    const screens = current.safety_screens || [];
    const myDay = await myDayFor(coupleId, user.id);
    const checkpoint = dueCheckpoint(myDay, screens, SCREEN_DUE_DAYS);
    if (checkpoint === null) return { saved: true, deferredForDays: 0 };

    await patchExtras(coupleId, {
      safety_deferrals: [
        ...(current.safety_deferrals || []),
        { onDay: checkpoint, deferredOnDay: myDay, deferredAt: new Date().toISOString() },
      ],
    });
    return { saved: true, deferredForDays: SCREEN_DEFER_DAYS };
  },

  async acknowledgeSafety(coupleId) {
    const user = await ensureUser();
    const current = await getExtras(coupleId, user.id);
    const screens = acknowledgeScreens(current.safety_screens || []);
    await patchExtras(coupleId, { safety_screens: screens });
    return { saved: true, mySafety: evaluatePartnerSafety(screens) };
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
    // enforce_day_pacing() raises here when a day is started early, and its
    // message is the one the user sees.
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
    // Recorded as what it is. It used to be stored as 'not_yet' with
    // usefulness 3 — a rating the person never gave — because the table did
    // not allow anything else. It does now.
    return this.submitDailyReview(coupleId, dayNumber, {
      practised: 'hard_day',
      usefulness: 0,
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
