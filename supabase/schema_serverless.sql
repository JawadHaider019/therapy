-- Serverless Full-Parity Migration for Two Hearts. One Journey.
-- Run in Supabase SQL Editor on top of schema.sql.

-- Remove the shared safety channel.
--
-- schema.sql once gave shared_reports a `safety_mode` boolean and
-- private_assessments a `safety_check` jsonb, and an Edge Function set the
-- former from the latter. shared_reports is readable by BOTH partners, so a
-- flag there disclosed which of the two raised it -- and in a controlling
-- relationship that disclosure is the dangerous event, not a warning about it.
-- The flag is gone, the Edge Function is deleted, and safety answers now live
-- only in private_extras.safety_screens, which is RLS-scoped to its author.
alter table public.shared_reports drop column if exists safety_mode;
alter table public.private_assessments drop column if exists safety_check;

alter table public.shared_reports
  add column if not exists focus_dimension_keys jsonb not null default '[]'::jsonb,
  add column if not exists custom_plan jsonb,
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

-- ---------------------------------------------------------------- onboarding
--
-- Onboarding runs entirely through SECURITY DEFINER RPCs below, so the client
-- needs NO direct insert or select on couples / couple_members.
--
-- An earlier version granted authenticated users `select ... using (true)` on
-- public.couples so the client could look a room up by its invite code. Since
-- sign-in here is anonymous and free, that let anybody run
-- `select * from couples` and read EVERY invite code, then insert themselves as
-- role B: into a stranger's room, and -- because of the unique (couple_id, role)
-- constraint -- locking the real partner out of their own. These drops are the
-- fix, and they are why join_couple_by_code() exists.
drop policy if exists "Authenticated users can create couples" on public.couples;
drop policy if exists "Authenticated users can find couple by code" on public.couples;
drop policy if exists "Users can join couple as member" on public.couple_members;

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
  v_mutual_days jsonb := '[]'::jsonb;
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

  -- Every day BOTH partners have completed. Facts only: the wording comes from
  -- dailyMutualAdviceForDays() in server/privacyEngine.js, shared with the
  -- Express backend so there is one copy of the copy.
  v_mutual_days := public.mutual_completed_days(p_couple_id);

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
    focus_dimension_keys, mutual_days, holistic_status, updated_at
  )
  values (
    p_couple_id, true, v_beg, v_cur,
    to_jsonb(v_lowest[1:3]), v_mutual_days, v_holistic, now()
  )
  on conflict (couple_id) do update set
    ready = true,
    beginning_scores = excluded.beginning_scores,
    current_scores = excluded.current_scores,
    focus_dimension_keys = excluded.focus_dimension_keys,
    mutual_days = excluded.mutual_days,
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
  v_attempts integer;
begin
  if v_new_uid is null then
    raise exception 'Not authenticated';
  end if;

  -- Throttled like join_couple_by_code(), and for a stronger reason: a match
  -- here hands over one partner's whole private track, safety screens
  -- included, and reassigns every row to the caller. Same window, same
  -- counter, same stated limitation — a new anonymous account resets it, so
  -- the length of the code is what makes guessing infeasible.
  insert into public.join_attempts as ja (user_id, attempts, window_started_at)
  values (v_new_uid, 1, now())
  on conflict (user_id) do update set
    attempts = case
      when ja.window_started_at < now() - interval '15 minutes' then 1
      else ja.attempts + 1
    end,
    window_started_at = case
      when ja.window_started_at < now() - interval '15 minutes' then now()
      else ja.window_started_at
    end
  returning ja.attempts into v_attempts;

  if v_attempts > 10 then
    raise exception 'Too many recovery code attempts. Please wait a few minutes and try again.';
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

-- ------------------------------------------------------------- onboarding RPCs
--
-- Creating and joining a room both run inside Postgres, so the client never
-- needs select or insert rights on couples / couple_members. See the dropped
-- policies above for why: a readable couples table is a readable list of every
-- invite code.

/**
 * Invite code: 10 characters from gen_random_bytes over a 32-symbol alphabet
 * with the confusable glyphs (I, O, 0, 1) removed -- ~2^50 combinations, and
 * codes that survive being read aloud or copied off a screen.
 *
 * The client used to generate these as 6 characters from Math.random(): about
 * 9e8 combinations from a non-cryptographic PRNG, chosen in the browser. Same
 * alphabet and length as server/index.js now, so both backends match.
 *
 * Not callable by clients; create_couple() reaches it as the definer.
 */
create or replace function public.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := gen_random_bytes(10);
  v_out text := '';
  i integer;
begin
  -- 256 is a multiple of 32, so the modulus is unbiased.
  for i in 0..9 loop
    v_out := v_out || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return v_out;
end;
$$;

create or replace function public.create_couple()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_couple_id uuid;
  v_tries integer := 0;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  loop
    v_tries := v_tries + 1;
    v_code := public.generate_invite_code();
    begin
      insert into public.couples (invite_code) values (v_code) returning id into v_couple_id;
      exit;
    exception when unique_violation then
      if v_tries >= 5 then raise; end if;
    end;
  end loop;

  insert into public.couple_members (couple_id, user_id, role)
  values (v_couple_id, v_uid, 'A');

  return jsonb_build_object('coupleId', v_couple_id, 'inviteCode', v_code, 'partnerId', 'A');
end;
$$;

/**
 * Attempt counter for join_couple_by_code. No RLS policies on purpose: only
 * SECURITY DEFINER functions touch this table.
 *
 * LIMITATION, stated rather than hidden: this throttles per account, and
 * anonymous sign-in is free, so a determined attacker can mint new accounts.
 * It exists to stop a trivial loop, not a funded one. What actually makes
 * guessing infeasible is the 10-character code above; rooms created before it
 * still carry 6-character codes.
 */
create table if not exists public.join_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  attempts integer not null default 0,
  window_started_at timestamptz not null default now()
);

alter table public.join_attempts enable row level security;

create or replace function public.join_couple_by_code(p_invite_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_couple record;
  v_role text;
  v_attempts integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  v_code := upper(regexp_replace(coalesce(p_invite_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if v_code = '' then
    raise exception 'Invite code is required';
  end if;

  -- Fixed window: 10 attempts per 15 minutes, matching server/rateLimit.js.
  insert into public.join_attempts as ja (user_id, attempts, window_started_at)
  values (v_uid, 1, now())
  on conflict (user_id) do update set
    attempts = case
      when ja.window_started_at < now() - interval '15 minutes' then 1
      else ja.attempts + 1
    end,
    window_started_at = case
      when ja.window_started_at < now() - interval '15 minutes' then now()
      else ja.window_started_at
    end
  returning ja.attempts into v_attempts;

  if v_attempts > 10 then
    raise exception 'Too many invite code attempts. Please wait a few minutes and try again.';
  end if;

  select * into v_couple from public.couples where invite_code = v_code;
  if not found then
    raise exception 'Invite code not found';
  end if;

  -- Already a member: re-enter cleanly rather than failing on the unique index.
  select role into v_role
  from public.couple_members
  where couple_id = v_couple.id and user_id = v_uid;

  if found then
    return jsonb_build_object(
      'coupleId', v_couple.id, 'inviteCode', v_couple.invite_code, 'partnerId', v_role
    );
  end if;

  begin
    insert into public.couple_members (couple_id, user_id, role)
    values (v_couple.id, v_uid, 'B');
  exception when unique_violation then
    raise exception 'Both partner seats are already filled for this invite code.';
  end;

  return jsonb_build_object(
    'coupleId', v_couple.id, 'inviteCode', v_couple.invite_code, 'partnerId', 'B'
  );
end;
$$;

revoke all on function public.generate_invite_code() from public;
revoke all on function public.create_couple() from public;
revoke all on function public.join_couple_by_code(text) from public;
grant execute on function public.create_couple() to authenticated;
grant execute on function public.join_couple_by_code(text) to authenticated;

-- -------------------------------------------------------------- recovery codes
--
-- The recovery code restores one partner's own track on a new device. It is a
-- credential, so: it is NOT returned by getState (it used to be, which put it
-- in the client's localStorage and on the settings screen permanently), it is
-- revealed only when the user asks, and it can be replaced.
--
-- Codes are 'TH-' plus 16 characters from the invite-code alphabet, matching
-- server/index.js. Rows created before this carry 'TH-' plus 12 hex characters
-- and keep working; rotating one upgrades it.

create or replace function public.generate_recovery_code()
returns text
language plpgsql
volatile
set search_path = public, extensions
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := gen_random_bytes(16);
  v_out text := '';
  i integer;
begin
  for i in 0..15 loop
    v_out := v_out || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;
  return 'TH-' || v_out;
end;
$$;

alter table public.couple_members
  alter column recovery_code set default public.generate_recovery_code();

/**
 * Replaces this partner's recovery code. For the case the whole design exists
 * to answer: it has been seen by someone it was not meant for.
 */
create or replace function public.rotate_my_recovery_code(p_couple_id uuid)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := public.generate_recovery_code();
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.couple_members
  set recovery_code = v_code
  where couple_id = p_couple_id and user_id = auth.uid();

  if not found then
    raise exception 'Not a member of this couple';
  end if;

  return v_code;
end;
$$;

revoke all on function public.generate_recovery_code() from public;
revoke all on function public.rotate_my_recovery_code(uuid) from public;
grant execute on function public.rotate_my_recovery_code(uuid) to authenticated;

-- ------------------------------------------------------------------ hard days
--
-- "Today was hard" is a first-class answer, not a missed day.
--
-- private_daily_reviews.practised allowed only yes/partially/not_yet and
-- usefulness only 1..5, so this backend recorded a hard day as
-- practised = 'not_yet' with usefulness = 3 — a value the person never gave.
-- That made hard days indistinguishable from skipped ones, counted them
-- against the couple's shared practice level, and put a fabricated rating into
-- the data the report averages. The programme tells people a hard day costs
-- nothing; the storage has to agree.

alter table public.private_daily_reviews
  drop constraint if exists private_daily_reviews_practised_check;

alter table public.private_daily_reviews
  add constraint private_daily_reviews_practised_check
  check (practised in ('yes', 'partially', 'not_yet', 'hard_day'));

-- 0 means "not rated", which is what a hard day leaves behind.
alter table public.private_daily_reviews
  drop constraint if exists private_daily_reviews_usefulness_check;

alter table public.private_daily_reviews
  add constraint private_daily_reviews_usefulness_check
  check (usefulness between 0 and 5);

-- ---------------------------------------------------------------- pace, in sync
--
-- `inSyncWithPartner` was hardcoded false on this backend, so every user was
-- permanently told they were out of step with their partner. Computing it in
-- the client would mean reading the other partner's rows, which row-level
-- security correctly forbids — so it is computed here and only a boolean comes
-- back. No day number for either partner ever leaves Postgres.

/** Consecutive completed days, plus one: the day this member is on. 1..31. */
create or replace function public.consecutive_day(p_couple_id uuid, p_user_id uuid)
returns integer
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(min(gs), 31)
  from generate_series(1, 31) gs
  where not exists (
    select 1 from public.private_daily_reviews r
    where r.couple_id = p_couple_id
      and r.user_id = p_user_id
      and r.day_number = gs
  );
$$;

create or replace function public.partner_in_sync(p_couple_id uuid)
returns boolean
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_other uuid;
begin
  if v_me is null then
    raise exception 'Not authenticated';
  end if;

  if not exists (
    select 1 from public.couple_members where couple_id = p_couple_id and user_id = v_me
  ) then
    raise exception 'Not a member of this couple';
  end if;

  select user_id into v_other
  from public.couple_members
  where couple_id = p_couple_id and user_id <> v_me
  limit 1;

  -- Nobody to be out of step with yet.
  if v_other is null then
    return false;
  end if;

  return public.consecutive_day(p_couple_id, v_me) = public.consecutive_day(p_couple_id, v_other);
end;
$$;

revoke all on function public.consecutive_day(uuid, uuid) from public;
revoke all on function public.partner_in_sync(uuid) from public;
grant execute on function public.partner_in_sync(uuid) to authenticated;

-- ------------------------------------------------------- per-day shared advice
--
-- Both partners see a card for each day they have BOTH completed.
--
-- This RPC stores only the FACT — the list of day numbers — and the wording is
-- rendered by dailyMutualAdviceForDays() in server/privacyEngine.js, which the
-- Express backend uses too. Writing the prose in PL/pgSQL as well would mean
-- two copies of the same paragraph in two languages, and this codebase has
-- already been bitten by exactly that kind of drift. The client cannot compute
-- the list itself: that needs the other partner's rows, which row-level
-- security correctly forbids.

alter table public.shared_reports
  add column if not exists mutual_days jsonb not null default '[]'::jsonb;

-- The rendered paragraph is no longer stored, only the day list it is built
-- from, so there is nowhere for a stale copy of the wording to survive.
alter table public.shared_reports drop column if exists daily_mutual_advice;

create or replace function public.mutual_completed_days(p_couple_id uuid)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(day_number order by day_number), '[]'::jsonb)
  from (
    select day_number
    from public.private_daily_reviews
    where couple_id = p_couple_id
    group by day_number
    having count(distinct user_id) >= 2
  ) both_done;
$$;

revoke all on function public.mutual_completed_days(uuid) from public;

-- -------------------------------------------------------- one day per day
--
-- The programme is a daily habit and the gap between the days is the
-- mechanism. Without this, anyone could click through all thirty days in an
-- afternoon and finish with a completed programme and no practice.
--
-- Enforced by a trigger rather than in the adapter, because this backend talks
-- to Postgres straight from the browser: a rule that lives only in the client
-- is a rule anyone can skip with a console. Twenty hours from the last
-- completed day, so an evening session yesterday does not block an afternoon
-- session today. Editing a day already recorded stays allowed.

create or replace function public.enforce_day_pacing()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_interval interval := make_interval(hours => coalesce(
    nullif(current_setting('app.day_unlock_interval_hours', true), '')::numeric,
    20
  )::int);
  v_last timestamptz;
begin
  -- Only new days are paced.
  if exists (
    select 1 from public.private_daily_reviews
    where couple_id = new.couple_id
      and user_id = new.user_id
      and day_number = new.day_number
  ) then
    return new;
  end if;

  select max(submitted_at) into v_last
  from public.private_daily_reviews
  where couple_id = new.couple_id and user_id = new.user_id;

  if v_last is not null and now() < v_last + v_interval then
    raise exception
      'This programme runs one day at a time. Your next day opens at %.',
      to_char(v_last + v_interval, 'YYYY-MM-DD"T"HH24:MI:SSOF')
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_day_pacing on public.private_daily_reviews;
create trigger enforce_day_pacing
  before insert on public.private_daily_reviews
  for each row execute function public.enforce_day_pacing();

/** When this member may start their next day, or null if that is now. */
create or replace function public.next_day_available_at(p_couple_id uuid)
returns timestamptz
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_interval interval := make_interval(hours => coalesce(
    nullif(current_setting('app.day_unlock_interval_hours', true), '')::numeric,
    20
  )::int);
  v_last timestamptz;
  v_ready timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select max(submitted_at) into v_last
  from public.private_daily_reviews
  where couple_id = p_couple_id and user_id = auth.uid();

  if v_last is null then
    return null;
  end if;

  v_ready := v_last + v_interval;
  if v_ready > now() then
    return v_ready;
  end if;
  return null;
end;
$$;

revoke all on function public.next_day_available_at(uuid) from public;
grant execute on function public.next_day_available_at(uuid) to authenticated;
