-- Step 2 schema: profiles, the lesson catalog and the official learning progress.
-- docs/architecture.md ("Tables"), docs/privacy.md. Rules R26, R28, R29; decisions D1, D24.
--
-- Security model (D24): clients may only SELECT their own rows (the catalog: any signed-in user).
-- Every write goes through an Edge Function that uses the secret key, so no table has a client
-- insert, update or delete policy, and those privileges are revoked from anon and authenticated.
-- Every user-owned row references auth.users ON DELETE CASCADE, so deleting the auth user deletes
-- everything (R28).

-- ---------------------------------------------------------------------------------------------
-- profiles: one row per user, created by a trigger on auth.users (below). Stores only what R26
-- and docs/privacy.md list. The time zone stays null until the first sync sets it (D2, D3).
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  time_zone text,
  time_zone_changed_at timestamptz,
  daily_goal_minutes smallint not null default 10
    constraint profiles_daily_goal_minutes_check check (daily_goal_minutes in (5, 10, 15, 20)),
  ui_language text
    constraint profiles_ui_language_check check (ui_language in ('hy', 'en')),
  consent_learning_data_at timestamptz,
  terms_version text,
  terms_accepted_at timestamptz,
  age_confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------
-- lessons_catalog: written only by `catalog:publish` (secret key); minutes come from here (D7).
create table public.lessons_catalog (
  lesson_id text primary key,
  course_id text not null,
  level smallint not null constraint lessons_catalog_level_check check (level >= 1),
  position smallint not null constraint lessons_catalog_position_check check (position >= 1),
  est_minutes smallint not null
    constraint lessons_catalog_est_minutes_check check (est_minutes between 1 and 60),
  exercise_count smallint not null
    constraint lessons_catalog_exercise_count_check check (exercise_count >= 1),
  version integer not null constraint lessons_catalog_version_check check (version >= 1),
  status text not null
    constraint lessons_catalog_status_check check (status in ('draft', 'in_review', 'approved'))
);

-- sync reads a course's lessons in order to check unlocks (R30).
create index lessons_catalog_course_order_idx on public.lessons_catalog (course_id, level, position);

-- ---------------------------------------------------------------------------------------------
-- course_enrollment: which courses a user takes and where they are in each.
-- current_lesson_id has no foreign key: the catalog is republished independently.
create table public.course_enrollment (
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id text not null,
  added_at timestamptz not null default now(),
  active boolean not null default true,
  current_lesson_id text not null,
  primary key (user_id, course_id)
);

-- ---------------------------------------------------------------------------------------------
-- lesson_results: every result the phone sent, with the server's verdict (D10–D13).
-- lesson_id has no foreign key: a rejected result may name a lesson the catalog doesn't have, and
-- Practice sessions have none.
create table public.lesson_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_result_id uuid not null,
  kind text not null constraint lesson_results_kind_check check (kind in ('lesson', 'practice')),
  lesson_id text,
  course_id text not null,
  started_at timestamptz not null,
  finished_at timestamptz not null,
  received_at timestamptz not null default now(),
  local_date date not null,
  minutes smallint not null constraint lesson_results_minutes_check check (minutes >= 0),
  exercise_count smallint not null
    constraint lesson_results_exercise_count_check check (exercise_count >= 0),
  mistakes smallint not null constraint lesson_results_mistakes_check check (mistakes >= 0),
  is_repeat boolean not null default false,
  status text not null
    constraint lesson_results_status_check check (status in ('accepted', 'progress_only', 'rejected')),
  flags text[] not null default '{}',
  constraint lesson_results_lesson_needs_id_check check (kind <> 'lesson' or lesson_id is not null),
  -- Each result is counted once (D13).
  constraint lesson_results_user_client_result_key unique (user_id, client_result_id)
);

-- sync rebuilds the touched days and reads which lessons a user has completed.
create index lesson_results_user_local_date_idx on public.lesson_results (user_id, local_date);
create index lesson_results_user_lesson_idx on public.lesson_results (user_id, lesson_id);
-- The rate check (D10) and "recent results" read by finish time.
create index lesson_results_user_finished_at_idx on public.lesson_results (user_id, finished_at);

-- ---------------------------------------------------------------------------------------------
-- daily_activity: the official total for each day (R29). goal_minutes keeps the goal that applied
-- on that day (D1); protected marks a time-zone change date (D3).
create table public.daily_activity (
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  minutes integer not null default 0 constraint daily_activity_minutes_check check (minutes >= 0),
  goal_minutes smallint not null
    constraint daily_activity_goal_minutes_check check (goal_minutes in (5, 10, 15, 20)),
  goal_met boolean not null default false,
  protected boolean not null default false,
  primary key (user_id, local_date)
);

-- ---------------------------------------------------------------------------------------------
-- streaks: a cache of the replay (D4), rewritten after every accepted result.
create table public.streaks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  current integer not null default 0 constraint streaks_current_check check (current >= 0),
  longest integer not null default 0,
  grace_days smallint not null default 0
    constraint streaks_grace_days_check check (grace_days between 0 and 2),
  last_goal_date date,
  computed_at timestamptz not null default now(),
  constraint streaks_longest_check check (longest >= current)
);

-- ---------------------------------------------------------------------------------------------
-- time_zone_changes: every saved change (D3). from_tz is null for the first time zone.
create table public.time_zone_changes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  changed_at timestamptz not null default now(),
  from_tz text,
  to_tz text not null
);

create index time_zone_changes_user_changed_at_idx on public.time_zone_changes (user_id, changed_at);

-- ---------------------------------------------------------------------------------------------
-- New auth user → profile row with the default goal (D1).
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------------------------
-- Row-level security: SELECT only, own rows only (D24).
alter table public.profiles enable row level security;
alter table public.lessons_catalog enable row level security;
alter table public.course_enrollment enable row level security;
alter table public.lesson_results enable row level security;
alter table public.daily_activity enable row level security;
alter table public.streaks enable row level security;
alter table public.time_zone_changes enable row level security;

create policy "Users read their own profile" on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Signed-in users read the catalog" on public.lessons_catalog
  for select to authenticated using (true);
create policy "Users read their own enrollments" on public.course_enrollment
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own results" on public.lesson_results
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own daily activity" on public.daily_activity
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own streak" on public.streaks
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own time zone changes" on public.time_zone_changes
  for select to authenticated using (user_id = (select auth.uid()));

-- Table privileges: anon gets nothing; authenticated may only SELECT (RLS narrows the rows).
-- Without these revokes Supabase's default grants would let a client write wherever a policy
-- allowed it; with them a client write fails with "permission denied" even if a policy is added
-- by mistake.
revoke all on table
  public.profiles, public.lessons_catalog, public.course_enrollment, public.lesson_results,
  public.daily_activity, public.streaks, public.time_zone_changes
  from anon, authenticated;

grant select on table
  public.profiles, public.lessons_catalog, public.course_enrollment, public.lesson_results,
  public.daily_activity, public.streaks, public.time_zone_changes
  to authenticated;

revoke all on all sequences in schema public from anon, authenticated;

-- Edge Functions and catalog:publish write as service_role (secret key). Granted explicitly so
-- writes don't depend on a project's default grants.
grant select, insert, update, delete on table
  public.profiles, public.lessons_catalog, public.course_enrollment, public.lesson_results,
  public.daily_activity, public.streaks, public.time_zone_changes
  to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Tables and sequences created later in public start with no client privileges; each migration
-- grants SELECT to authenticated where a table should be readable (D24).
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
