-- IronRank Supabase schema
-- Run this in Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Iron Lifter'
    check (char_length(display_name) between 1 and 32)
    check (display_name ~ '^[[:alnum:] _.\\-]+$'),
  sex text not null default 'male' check (sex in ('male', 'female')),
  preferred_unit text not null default 'kg' check (preferred_unit in ('kg', 'lb')),
  bodyweight_kg numeric(7,2) not null check (bodyweight_kg between 30 and 300),
  bench_kg numeric(7,2) not null check (bench_kg between 1 and 600),
  squat_kg numeric(7,2) not null check (squat_kg between 1 and 600),
  deadlift_kg numeric(7,2) not null check (deadlift_kg between 1 and 600),
  ohp_kg numeric(7,2) not null check (ohp_kg between 1 and 600),
  total_kg numeric(7,2) not null check (total_kg >= 0),
  relative_ratio numeric(8,4) not null check (relative_ratio >= 0),
  ironrank_score numeric(5,1) not null check (ironrank_score >= 0 and ironrank_score <= 100),
  tier text not null check (tier in ('Iron', 'Bronze', 'Silver', 'Gold', 'Diamond', 'Titan')),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.lift_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bodyweight_kg numeric(7,2) not null check (bodyweight_kg between 30 and 300),
  bench_kg numeric(7,2) not null check (bench_kg between 1 and 600),
  squat_kg numeric(7,2) not null check (squat_kg between 1 and 600),
  deadlift_kg numeric(7,2) not null check (deadlift_kg between 1 and 600),
  ohp_kg numeric(7,2) not null check (ohp_kg between 1 and 600),
  ironrank_score numeric(5,1) not null check (ironrank_score >= 0 and ironrank_score <= 100),
  tier text not null check (tier in ('Iron', 'Bronze', 'Silver', 'Gold', 'Diamond', 'Titan')),
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  logged_at timestamptz not null default timezone('utc', now())
);

create index if not exists profiles_score_idx on public.profiles (ironrank_score desc);
create index if not exists profiles_tier_idx on public.profiles (tier);
create index if not exists profiles_name_idx on public.profiles (display_name);
create index if not exists lift_logs_user_logged_idx on public.lift_logs (user_id, logged_at desc);

alter table public.profiles enable row level security;
alter table public.lift_logs enable row level security;

create policy "Public profiles are readable"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

create policy "Users insert their own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users update their own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and verification_status = 'unverified'
  );

create policy "Users delete their own profile"
  on public.profiles
  for delete
  to authenticated
  using (auth.uid() = user_id);

create policy "Users read their own lift logs"
  on public.lift_logs
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users insert their own lift logs"
  on public.lift_logs
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users update their own lift logs"
  on public.lift_logs
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete their own lift logs"
  on public.lift_logs
  for delete
  to authenticated
  using (auth.uid() = user_id);
