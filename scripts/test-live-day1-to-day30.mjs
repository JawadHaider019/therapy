import { createClient } from '@supabase/supabase-js';
import { BASELINE_QUESTIONS } from '../src/data/assessment.js';

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env');
}

function makeAnswers(targetScore) {
  const answers = {};
  for (const q of BASELINE_QUESTIONS) {
    const score = q.reverse ? 6 - targetScore : targetScore;
    answers[q.id] = { dimension: q.dimension, score, reverse: Boolean(q.reverse) };
  }
  return answers;
}

const sbA = createClient(url, anonKey);
const sbB = createClient(url, anonKey);

console.log('1. Signing in Partner A and Partner B anonymously on live Supabase...');
const { data: authA, error: eA } = await sbA.auth.signInAnonymously();
if (eA) throw eA;
const { data: authB, error: eB } = await sbB.auth.signInAnonymously();
if (eB) throw eB;

const inviteCode = 'LIVE' + Math.random().toString(36).substring(2, 6).toUpperCase();
const { data: couple, error: cErr } = await sbA
  .from('couples')
  .insert({ invite_code: inviteCode })
  .select()
  .single();
if (cErr) throw cErr;

await sbA.from('couple_members').insert({ couple_id: couple.id, user_id: authA.user.id, role: 'A' });
await sbB.from('couple_members').insert({ couple_id: couple.id, user_id: authB.user.id, role: 'B' });

const { data: recA } = await sbA.rpc('get_my_recovery_code', { p_couple_id: couple.id });
console.log(`2. Created live couple ${couple.id} (Invite: ${inviteCode}, Partner A Recovery: ${recA})`);

// Baseline assessments + suitability
await sbA.from('private_assessments').upsert({ couple_id: couple.id, user_id: authA.user.id, answers: makeAnswers(2) });
await sbB.from('private_assessments').upsert({ couple_id: couple.id, user_id: authB.user.id, answers: makeAnswers(3) });
await sbA.from('private_extras').upsert({
  couple_id: couple.id,
  user_id: authA.user.id,
  profile: { conflictStyle: 'space', careNeed: 'listening', currentWeight: 'distance', setting: 'long_distance' },
  suitability: { verdict: 'good' },
  safety_screens: [{ onDay: 1, level: 'none', acknowledged: true }],
});
await sbB.from('private_extras').upsert({
  couple_id: couple.id,
  user_id: authB.user.id,
  profile: { conflictStyle: 'talk_now', careNeed: 'reassurance', currentWeight: 'calm', setting: 'long_distance' },
  suitability: { verdict: 'good' },
  safety_screens: [{ onDay: 1, level: 'none', acknowledged: true }],
});
await sbA.rpc('sync_shared_report', { p_couple_id: couple.id });

console.log('3. Submitting Day 1 through Day 30 reviews for both partners on live Supabase...');
for (let day = 1; day <= 30; day++) {
  await sbA.from('private_daily_reviews').upsert({
    couple_id: couple.id,
    user_id: authA.user.id,
    day_number: day,
    daily_answer: `Live test Day ${day} A`,
    practised: 'yes',
    usefulness: 5,
    private_reflection: `Private A Day ${day}`,
  });
  await sbB.from('private_daily_reviews').upsert({
    couple_id: couple.id,
    user_id: authB.user.id,
    day_number: day,
    daily_answer: `Live test Day ${day} B`,
    practised: 'yes',
    usefulness: 4,
    private_reflection: `Private B Day ${day}`,
  });

  if (day === 1) {
    await sbA.rpc('sync_shared_report', { p_couple_id: couple.id });
  }
  if (day % 5 === 0 || day === 1) {
    console.log(`   - Completed Day ${String(day).padStart(2, '0')} for both Partner A & Partner B`);
  }
}

// Day 15 & Day 30 re-assessments + Weekly holistic check-in
await sbA.from('private_extras').update({
  reassessments: {
    15: { onDay: 15, answers: makeAnswers(3) },
    30: { onDay: 30, answers: makeAnswers(4) },
  },
  safety_screens: [
    { onDay: 1, level: 'none', acknowledged: true },
    { onDay: 10, level: 'none', acknowledged: true },
    { onDay: 20, level: 'none', acknowledged: true },
  ],
}).eq('couple_id', couple.id).eq('user_id', authA.user.id);

await sbB.from('private_extras').update({
  reassessments: {
    15: { onDay: 15, answers: makeAnswers(4) },
    30: { onDay: 30, answers: makeAnswers(5) },
  },
  safety_screens: [
    { onDay: 1, level: 'none', acknowledged: true },
    { onDay: 10, level: 'none', acknowledged: true },
    { onDay: 20, level: 'none', acknowledged: true },
  ],
}).eq('couple_id', couple.id).eq('user_id', authB.user.id);

await sbA.from('private_weekly_checkins').insert({
  couple_id: couple.id,
  user_id: authA.user.id,
  label: 'Day 30 Final Check-in',
  dimension_ratings: { respect_acceptance: 4, emotional_security: 4, trust_consistency: 5, communication: 4, connection_affection: 5 },
  holistic: { safe: true, respected: true, heard: true, willingToContinue: true },
});
await sbB.from('private_weekly_checkins').insert({
  couple_id: couple.id,
  user_id: authB.user.id,
  label: 'Day 30 Final Check-in',
  dimension_ratings: { respect_acceptance: 5, emotional_security: 4, trust_consistency: 5, communication: 5, connection_affection: 5 },
  holistic: { safe: true, respected: true, heard: true, willingToContinue: true },
});

await sbA.rpc('sync_shared_report', { p_couple_id: couple.id });
const { data: shared } = await sbA.from('shared_reports').select('*').eq('couple_id', couple.id).single();

console.log('4. Calling live Vercel AI Narrator (https://therapy-143.vercel.app/api/narrator)...');
const aiRes = await fetch('https://therapy-143.vercel.app/api/narrator', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    coupleId: couple.id,
    checkinCount: 2,
    sharedReport: {
      ready: true,
      unlockedDay: 31,
      beginningScores: shared.beginning_scores,
      currentScores: shared.current_scores,
      currentScoresMeasured: true,
      practiceLevel: 'high',
      focusDimensionKeys: shared.focus_dimension_keys,
      holisticStatus: shared.holistic_status,
    },
  }),
});
const aiJson = await aiRes.json();

console.log('\n=== LIVE DAY 30 RESULTS ===');
console.log('Shared Report Ready:', shared.ready);
console.log('Beginning Scores:', shared.beginning_scores);
console.log('Day 1 Mutual Advice:', shared.daily_mutual_advice?.['1']?.headline);
console.log('Holistic Status:', shared.holistic_status);
console.log('Live Vercel AI Status:', aiRes.status, 'Headline:', aiJson?.narrative?.headline || 'fallback');
console.log('Partner A Live Recovery URL:', `https://therapy-143.vercel.app/?recover=${recA}`);
