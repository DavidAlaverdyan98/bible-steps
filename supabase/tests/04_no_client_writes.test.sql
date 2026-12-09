-- D24, R29: no client can insert, update, delete or truncate in any table. All writes go through
-- Edge Functions, which use the secret key. A refused write fails with "permission denied" (42501).
begin;
create extension if not exists pgtap with schema extensions;

-- Start from an empty catalog (catalog:publish may have filled it); rolled back at the end.
delete from public.lessons_catalog;

select plan(59);

insert into auth.users (id, aud, role, email)
values ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local');

insert into public.lessons_catalog
  (lesson_id, course_id, level, position, est_minutes, exercise_count, version, status)
values ('sb-1-01', 'simple-bible', 1, 1, 4, 6, 1, 'approved');

insert into public.streaks (user_id) values ('11111111-1111-1111-1111-111111111111');

-- Each table with a column to "update" to itself.
create temporary table targets (tbl text, col text) on commit drop;
insert into targets values
  ('profiles', 'daily_goal_minutes'),
  ('lessons_catalog', 'est_minutes'),
  ('course_enrollment', 'active'),
  ('lesson_results', 'minutes'),
  ('daily_activity', 'minutes'),
  ('streaks', 'current'),
  ('time_zone_changes', 'to_tz');
grant select on targets to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Anonymous.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok(format('insert into public.%I default values', tbl), '42501', null,
                 'D24: anon can''t insert into ' || tbl) from targets;
select throws_ok(format('update public.%I set %I = %I', tbl, col, col), '42501', null,
                 'D24: anon can''t update ' || tbl) from targets;
select throws_ok(format('delete from public.%I', tbl), '42501', null,
                 'D24: anon can''t delete from ' || tbl) from targets;
select throws_ok(format('truncate public.%I', tbl), '42501', null,
                 'D24: anon can''t truncate ' || tbl) from targets;

-- ---------------------------------------------------------------------------------------------
-- Signed in, even on their own rows.
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select throws_ok(format('insert into public.%I default values', tbl), '42501', null,
                 'D24: a signed-in user can''t insert into ' || tbl) from targets;
select throws_ok(format('update public.%I set %I = %I', tbl, col, col), '42501', null,
                 'D24: a signed-in user can''t update ' || tbl) from targets;
select throws_ok(format('delete from public.%I', tbl), '42501', null,
                 'D24: a signed-in user can''t delete from ' || tbl) from targets;
select throws_ok(format('truncate public.%I', tbl), '42501', null,
                 'D24: a signed-in user can''t truncate ' || tbl) from targets;

-- R29: the official streak and goal are unchanged after all those attempts.
reset role;
select is((select daily_goal_minutes::int from public.profiles
            where user_id = '11111111-1111-1111-1111-111111111111'), 10,
          'R29: the profile is unchanged');
select is((select count(*)::int from public.streaks), 1, 'R29: the streak row is still there');

-- R29: the server's own role (Edge Functions) can write.
set local role service_role;
select lives_ok(
  $$update public.streaks set current = 1, longest = 1
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'R29: service_role (Edge Functions) can write the official streak');
reset role;

select * from finish();
rollback;
