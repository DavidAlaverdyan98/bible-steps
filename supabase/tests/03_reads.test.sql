-- Who can read what (D24, R26): anonymous users read nothing, a signed-in user reads only their own
-- rows, and the catalog is readable when signed in.
begin;
create extension if not exists pgtap with schema extensions;

-- Start from an empty catalog (catalog:publish may have filled it); rolled back at the end.
delete from public.lessons_catalog;

select plan(22);

-- Two users with one row in every user table, and one catalog lesson (written as the owner).
insert into auth.users (id, aud, role, email)
values ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
       ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

insert into public.lessons_catalog
  (lesson_id, course_id, level, position, est_minutes, exercise_count, version, status)
values ('sb-1-01', 'simple-bible', 1, 1, 4, 6, 1, 'approved');

insert into public.course_enrollment (user_id, course_id, current_lesson_id)
select id, 'simple-bible', 'sb-1-01' from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

insert into public.lesson_results (user_id, client_result_id, kind, lesson_id, course_id,
  started_at, finished_at, local_date, minutes, exercise_count, mistakes, status)
select id, gen_random_uuid(), 'lesson', 'sb-1-01', 'simple-bible',
  '2026-12-09T10:00:00Z', '2026-12-09T10:04:00Z', '2026-12-09', 4, 6, 1, 'accepted'
  from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

insert into public.daily_activity (user_id, local_date, minutes, goal_minutes)
select id, '2026-12-09', 4, 10 from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

insert into public.streaks (user_id)
select id from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

insert into public.time_zone_changes (user_id, to_tz)
select id, 'Asia/Yerevan' from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

-- ---------------------------------------------------------------------------------------------
-- Anonymous: every table refuses to be read.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok('select * from public.' || t, '42501', null,
                 'D24: anon can''t read ' || t)
  from unnest(array['profiles', 'lessons_catalog', 'course_enrollment', 'lesson_results',
                    'daily_activity', 'streaks', 'time_zone_changes']) as t;

-- ---------------------------------------------------------------------------------------------
-- User A: sees exactly their own row in each user table, and the catalog.
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select results_eq(
  format('select distinct user_id from public.%I', t),
  $$values ('11111111-1111-1111-1111-111111111111'::uuid)$$,
  'D24: user A reads only their own rows in ' || t
)
  from unnest(array['profiles', 'course_enrollment', 'lesson_results', 'daily_activity',
                    'streaks', 'time_zone_changes']) as t;

select is((select count(*)::int from public.lessons_catalog), 1,
          'D24: a signed-in user reads the catalog');

-- ---------------------------------------------------------------------------------------------
-- User B: the same, from the other side; A's rows stay invisible even when asked for by ID.
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

select is(
  (select count(*)::int from public.profiles
    where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'D24: user B can''t read user A''s profile by its ID'
);

select results_eq(
  format('select distinct user_id from public.%I', t),
  $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$,
  'D24: user B reads only their own rows in ' || t
)
  from unnest(array['profiles', 'course_enrollment', 'lesson_results', 'daily_activity',
                    'streaks', 'time_zone_changes']) as t;

select is((select count(*)::int from public.lessons_catalog), 1,
          'D24: user B reads the catalog too');

select * from finish();
rollback;
