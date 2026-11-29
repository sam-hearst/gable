-- One row each time a signed-in person runs a search (a first request or a
-- follow-up in the /search chat). This is Gable's "core action", so it is how
-- we count real users: someone with an account who searched at least once.
-- Run once in the Supabase SQL editor. Row level security means a signed-in
-- person can only add rows for themselves and can't read anyone's rows.

create table if not exists public.search_events (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  query text not null,
  created_at timestamptz not null default now()
);

alter table public.search_events enable row level security;

create policy "Add own searches" on public.search_events
  for insert to authenticated with check ((select auth.uid()) = user_id);

create index if not exists search_events_user_idx on public.search_events (user_id);

-- Aggregate counts for the course leaderboard (GET /api/metrics). Counts only:
-- no emails, names or search text leave the database. It runs as the table
-- owner so it can count rows the public key can't read.
create or replace function public.public_metrics()
returns json
language sql
security definer
set search_path = ''
as $$
  select json_build_object(
    'signups', (select count(*) from auth.users where email_confirmed_at is not null),
    'active_users', (select count(distinct user_id) from public.search_events),
    'waitlist', (select count(distinct lower(email)) from public.signups)
  );
$$;

revoke all on function public.public_metrics() from public;
grant execute on function public.public_metrics() to anon, authenticated;
