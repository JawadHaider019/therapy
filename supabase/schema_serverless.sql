-- Serverless Full-Parity Migration for Two Hearts. One Journey.
-- Run in Supabase SQL Editor on top of schema.sql.

alter table public.shared_reports
  add column if not exists focus_dimension_keys jsonb not null default '[]'::jsonb,
  add column if not exists custom_plan jsonb,
  add column if not exists daily_mutual_advice jsonb not null default '{}'::jsonb,
  add column if not exists current_scores_measured boolean not null default false,
  add column if not exists measurement_source text not null default 'none',
  add column if not exists practice_level text not null default 'none';

create table if not exists public.private_extras (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  profile jsonb,
  suitability jsonb,
  safety_screens jsonb not null default '[]'::jsonb,
  reassessments jsonb not null default '{}'::jsonb,
  hard_days jsonb not null default '{}'::jsonb,
  conversation_logs jsonb not null default '{}'::jsonb,
  pause jsonb,
  completed_cycles integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (couple_id, user_id)
);

alter table public.private_extras enable row level security;

drop policy if exists "Users manage own private extras" on public.private_extras;
create policy "Users manage own private extras"
  on public.private_extras for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Couples & couple_members policies for anonymous/authenticated onboarding
drop policy if exists "Authenticated users can create couples" on public.couples;
create policy "Authenticated users can create couples"
  on public.couples for insert
  to authenticated
  with check (true);

drop policy if exists "Authenticated users can find couple by code" on public.couples;
create policy "Authenticated users can find couple by code"
  on public.couples for select
  to authenticated
  using (true);

drop policy if exists "Users can join couple as member" on public.couple_members;
create policy "Users can join couple as member"
  on public.couple_members for insert
  to authenticated
  with check (auth.uid() = user_id);

create or replace function public.is_couple_member(p_couple_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.couple_members
    where couple_id = p_couple_id and user_id = auth.uid()
  );
$$;

drop policy if exists "Members can view couple membership roles" on public.couple_members;
create policy "Members can view couple membership roles"
  on public.couple_members for select
  to authenticated
  using (public.is_couple_member(couple_id));

-- SECURITY DEFINER RPC: aggregates private rows inside Postgres into shared_reports
-- without ever returning raw partner rows to the client.
create or replace function public.sync_shared_report(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assess_count integer;
  v_ready boolean := false;
  v_dims text[] := array['respect_acceptance','emotional_security','trust_consistency','communication','connection_affection'];
  v_dim text;
  v_beg jsonb := '{}'::jsonb;
  v_cur jsonb := '{}'::jsonb;
  v_avg numeric;
  v_lowest text[];
  v_day1_count integer;
  v_mutual jsonb := '{}'::jsonb;
  v_checkin_count integer;
  v_holistic jsonb := null;
  v_safe boolean;
  v_resp boolean;
  v_heard boolean;
  v_cont boolean;
begin
  if not exists (
    select 1 from public.couple_members where couple_id = p_couple_id and user_id = auth.uid()
  ) then
    raise exception 'Not a member of this couple';
  end if;

  select count(*) into v_assess_count from public.private_assessments where couple_id = p_couple_id;
  v_ready := v_assess_count >= 2;

  if not v_ready then
    insert into public.shared_reports (couple_id, ready, updated_at)
    values (p_couple_id, false, now())
    on conflict (couple_id) do update set ready = false, updated_at = now();
    return jsonb_build_object('ready', false);
  end if;

  -- Compute per-dimension averages (inverting reverse=true items on 1..5 scale)
  foreach v_dim in array v_dims loop
    select round(avg(
      case
        when coalesce((val->>'reverse')::boolean, false) then 6 - (val->>'score')::numeric
        else (val->>'score')::numeric
      end
    ), 2)
    into v_avg
    from public.private_assessments pa,
         jsonb_each(pa.answers) as kv(k, val)
    where pa.couple_id = p_couple_id
      and val->>'dimension' = v_dim;

    v_beg := v_beg || jsonb_build_object(v_dim, coalesce(v_avg, 3.0));
  end loop;

  v_cur := v_beg;

  -- Rank lowest 3 dimensions
  select array_agg(k order by (v_cur->>k)::numeric asc)
  into v_lowest
  from unnest(v_dims) as k;

  -- Check if both partners finished Day 1 (inference-proof mutual advice)
  select count(distinct user_id) into v_day1_count
  from public.private_daily_reviews
  where couple_id = p_couple_id and day_number = 1;

  if v_day1_count >= 2 then
    v_mutual := jsonb_build_object(
      '1', jsonb_build_object(
        'day', 1,
        'headline', 'Day 01 Shared Advice',
        'advice', 'Both of you completed today''s reflection—and showing up is what creates real change. Progress in any relationship comes from small, steady moments of patience, never from perfection or guilt.'
      )
    );
  end if;

  -- Holistic check-in status (if both partners logged at least one)
  select count(distinct user_id) into v_checkin_count
  from public.private_weekly_checkins
  where couple_id = p_couple_id and holistic is not null;

  if v_checkin_count >= 2 then
    select
      bool_and(coalesce((holistic->>'safe')::boolean, false)),
      bool_and(coalesce((holistic->>'respected')::boolean, false)),
      bool_and(coalesce((holistic->>'heard')::boolean, false)),
      bool_and(coalesce((holistic->>'willingToContinue')::boolean, false))
    into v_safe, v_resp, v_heard, v_cont
    from (
      select distinct on (user_id) holistic
      from public.private_weekly_checkins
      where couple_id = p_couple_id and holistic is not null
      order by user_id, submitted_at desc
    ) latest;

    v_holistic := jsonb_build_object(
      'allFeelSafe', v_safe,
      'allFeelRespected', v_resp,
      'allFeelHeard', v_heard,
      'allWillingToContinue', v_cont
    );
  end if;

  insert into public.shared_reports (
    couple_id, ready, beginning_scores, current_scores,
    focus_dimension_keys, daily_mutual_advice, holistic_status, updated_at
  )
  values (
    p_couple_id, true, v_beg, v_cur,
    to_jsonb(v_lowest[1:3]), v_mutual, v_holistic, now()
  )
  on conflict (couple_id) do update set
    ready = true,
    beginning_scores = excluded.beginning_scores,
    current_scores = excluded.current_scores,
    focus_dimension_keys = excluded.focus_dimension_keys,
    daily_mutual_advice = excluded.daily_mutual_advice,
    holistic_status = excluded.holistic_status,
    updated_at = now();

  return jsonb_build_object('ready', true);
end;
$$;

-- SECURITY DEFINER RPC: deletes ONLY the calling user's own private data
create or replace function public.delete_my_couple_data(p_couple_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.private_assessments where couple_id = p_couple_id and user_id = auth.uid();
  delete from public.private_daily_reviews where couple_id = p_couple_id and user_id = auth.uid();
  delete from public.private_weekly_checkins where couple_id = p_couple_id and user_id = auth.uid();
  delete from public.private_extras where couple_id = p_couple_id and user_id = auth.uid();
  delete from public.couple_members where couple_id = p_couple_id and user_id = auth.uid();
  perform public.sync_shared_report(p_couple_id);
  return jsonb_build_object('deleted', true);
end;
$$;

-- Private per-partner recovery code so a user can protect & restore their 30-day track
-- across devices or cleared browsers without needing an email or password.
alter table public.couple_members
  add column if not exists recovery_code text unique default (
    'TH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
  );

update public.couple_members
set recovery_code = 'TH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
where recovery_code is null;

create or replace function public.get_my_recovery_code(p_couple_id uuid)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select recovery_code
  from public.couple_members
  where couple_id = p_couple_id and user_id = auth.uid()
  limit 1;
$$;

create or replace function public.restore_session_by_code(p_recovery_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member record;
  v_invite text;
  v_new_uid uuid := auth.uid();
begin
  if v_new_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_member
  from public.couple_members
  where upper(recovery_code) = upper(trim(p_recovery_code))
  limit 1;

  if not found then
    raise exception 'Recovery code not found';
  end if;

  if v_member.user_id <> v_new_uid then
    update public.private_assessments set user_id = v_new_uid
      where couple_id = v_member.couple_id and user_id = v_member.user_id;
    update public.private_daily_reviews set user_id = v_new_uid
      where couple_id = v_member.couple_id and user_id = v_member.user_id;
    update public.private_weekly_checkins set user_id = v_new_uid
      where couple_id = v_member.couple_id and user_id = v_member.user_id;
    update public.private_extras set user_id = v_new_uid
      where couple_id = v_member.couple_id and user_id = v_member.user_id;
    update public.couple_members set user_id = v_new_uid
      where id = v_member.id;
  end if;

  select invite_code into v_invite from public.couples where id = v_member.couple_id;

  return jsonb_build_object(
    'coupleId', v_member.couple_id,
    'partnerId', v_member.role,
    'inviteCode', v_invite
  );
end;
$$;
