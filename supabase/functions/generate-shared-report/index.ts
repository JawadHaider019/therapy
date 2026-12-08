// Supabase Edge Function: generate-shared-report
// Runs with service_role privileges to aggregate private_assessments,
// private_daily_reviews, and private_weekly_checkins into shared_reports
// without ever exposing individual rows to either partner.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const { coupleId } = await req.json();
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const [{ data: assessments }, { data: reviews }, { data: checkins }] = await Promise.all([
    supabase.from('private_assessments').select('answers, safety_check').eq('couple_id', coupleId),
    supabase.from('private_daily_reviews').select('day_number, practised').eq('couple_id', coupleId),
    supabase
      .from('private_weekly_checkins')
      .select('user_id, dimension_ratings, holistic')
      .eq('couple_id', coupleId),
  ]);

  const safetyMode =
    (assessments ?? []).some(
      (a) => a.safety_check?.feelsIntimidated || a.safety_check?.feelsUnsafe
    ) || (checkins ?? []).some((c) => c.holistic?.safe === false);

  const ready = (assessments?.length ?? 0) >= 2;

  await supabase.from('shared_reports').upsert({
    couple_id: coupleId,
    ready,
    safety_mode: safetyMode,
    updated_at: new Date().toISOString(),
  });

  return new Response(JSON.stringify({ ok: true, ready, safetyMode }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
