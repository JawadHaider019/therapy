-- Production Supabase Schema for Two Hearts. One Journey.
-- Enforces strict Row Level Security (RLS) so neither partner can ever
-- read the other's private answers, reflections, or safety checks.

create extension if not exists "pgcrypto";

create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  invite_code text unique not null,
  unlocked_day integer not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists public.couple_members (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('A', 'B')),
  joined_at timestamptz not null default now(),
  unique (couple_id, user_id),
  unique (couple_id, role)
);

create table if not exists public.private_assessments (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  answers jsonb not null,
  safety_check jsonb not null default '{"feelsIntimidated": false, "feelsUnsafe": false}'::jsonb,
  submitted_at timestamptz not null default now(),
  unique (couple_id, user_id)
);

create table if not exists public.private_daily_reviews (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  day_number integer not null check (day_number between 1 and 30),
  daily_answer text default '',
  practised text not null check (practised in ('yes', 'partially', 'not_yet')),
  usefulness integer not null check (usefulness between 1 and 5),
  private_reflection text default '',
  submitted_at timestamptz not null default now(),
  unique (couple_id, user_id, day_number)
);

create table if not exists public.private_weekly_checkins (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  dimension_ratings jsonb not null,
  holistic jsonb,
  private_note text default '',
  submitted_at timestamptz not null default now()
);

create table if not exists public.shared_reports (
  couple_id uuid primary key references public.couples(id) on delete cascade,
  ready boolean not null default false,
  safety_mode boolean not null default false,
  beginning_scores jsonb,
  current_scores jsonb,
  focus_areas jsonb not null default '[]'::jsonb,
  shared_insights jsonb not null default '[]'::jsonb,
  recommended_action text,
  holistic_status jsonb,
  final_recommendations jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security on all tables
alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.private_assessments enable row level security;
alter table public.private_daily_reviews enable row level security;
alter table public.private_weekly_checkins enable row level security;
alter table public.shared_reports enable row level security;

-- Private tables: ONLY the owning user can read or write their own rows
create policy "Users can view own assessment"
  on public.private_assessments for select
  using (auth.uid() = user_id);

create policy "Users can insert own assessment"
  on public.private_assessments for insert
  with check (auth.uid() = user_id);

create policy "Users can update own assessment"
  on public.private_assessments for update
  using (auth.uid() = user_id);

create policy "Users can view own daily reviews"
  on public.private_daily_reviews for select
  using (auth.uid() = user_id);

create policy "Users can insert own daily reviews"
  on public.private_daily_reviews for insert
  with check (auth.uid() = user_id);

create policy "Users can update own daily reviews"
  on public.private_daily_reviews for update
  using (auth.uid() = user_id);

create policy "Users can view own weekly checkins"
  on public.private_weekly_checkins for select
  using (auth.uid() = user_id);

create policy "Users can insert own weekly checkins"
  on public.private_weekly_checkins for insert
  with check (auth.uid() = user_id);

-- Shared tables: Members of the couple can read shared_reports;
-- Only service_role (Edge Function) writes to shared_reports.
create policy "Couple members can view shared report"
  on public.shared_reports for select
  using (
    exists (
      select 1 from public.couple_members cm
      where cm.couple_id = shared_reports.couple_id
        and cm.user_id = auth.uid()
    )
  );

create policy "Couple members can view couple metadata"
  on public.couples for select
  using (
    exists (
      select 1 from public.couple_members cm
      where cm.couple_id = couples.id
        and cm.user_id = auth.uid()
    )
  );
