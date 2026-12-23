-- Racha shares its Supabase project with another app, so everything lives in its own schema
-- and nothing outside that schema is changed.

create schema racha;

-- Who may use Racha. The project's login is shared, so being logged in is not enough.
-- Only the project's owner can change this table: the app has no access to it.
create table racha.members (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table racha.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 1000000),
  updated_at timestamptz not null default now()
);

create table racha.reports (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  item text not null check (length(item) < 300),
  exercise jsonb not null check (pg_column_size(exercise) < 20000),
  answer text check (length(answer) < 1000),
  comment text not null default '' check (length(comment) <= 1000)
);
create index reports_user_id on racha.reports (user_id);

-- Runs as its owner, because the app itself cannot read the list of members.
create function racha.is_member() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from racha.members where user_id = (select auth.uid())) $$;

alter table racha.members enable row level security;
alter table racha.progress enable row level security;
alter table racha.reports enable row level security;

create policy "members use their own progress" on racha.progress
  for all to authenticated
  using (user_id = (select auth.uid()) and (select racha.is_member()))
  with check (user_id = (select auth.uid()) and (select racha.is_member()));

create policy "members file their own reports" on racha.reports
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select racha.is_member()));

-- Signed out (anon) gets nothing at all. Logged in gets only what the app does.
revoke all on function racha.is_member() from public;
grant usage on schema racha to authenticated;
grant execute on function racha.is_member() to authenticated;
grant select, insert, update on racha.progress to authenticated;
grant insert on racha.reports to authenticated;
