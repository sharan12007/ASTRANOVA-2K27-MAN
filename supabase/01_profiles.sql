-- ==================================================================
-- Astranova 2K27: player profiles
-- Run once in Supabase → SQL Editor → New query → paste → Run.
-- Safe to run again: it only creates what is missing.
--
-- Each signed-in Google user has at most one row, keyed by their
-- Supabase user id. Row Level Security lets a user read and write
-- only their own row, and the email must be their Google email.
-- ==================================================================

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  email       text not null,
  full_name   text not null check (char_length(full_name) between 1 and 60),
  college     text not null check (char_length(college) between 1 and 90),
  phone       text not null constraint profiles_phone_10_digits check (phone ~ '^[0-9]{10}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

grant select, insert, update on public.profiles to authenticated;

drop policy if exists "profiles: read own"   on public.profiles;
drop policy if exists "profiles: insert own" on public.profiles;
drop policy if exists "profiles: update own" on public.profiles;

create policy "profiles: read own" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "profiles: insert own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id and email = (select auth.jwt() ->> 'email'));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id and email = (select auth.jwt() ->> 'email'));

-- Keep updated_at current on every change.
create or replace function public.profiles_touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.profiles_touch_updated_at();
