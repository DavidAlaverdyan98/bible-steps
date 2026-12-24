-- D1: a new auth user gets a profile with the default goal.
-- R28: deleting the auth user deletes every row of that user, in every table.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

insert into auth.users (id, aud, role, email)
values ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
       ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

select is(
  (select daily_goal_minutes::int from public.profiles
    where user_id = '11111111-1111-1111-1111-111111111111'),
  10,
  'D1: the trigger creates the profile with a daily goal of 10'
);

select is(
  (select time_zone from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'),
  null,
  'D2: the time zone stays empty until the first sync'
);

-- One row in every user table, for both users.
insert into public.course_enrollment (user_id, course_id, current_lesson_id)
select id, 'simple-bible', 'sb-1-01' from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

insert into public.lesson_results (user_id, client_result_id, kind, lesson_id, course_id,
  started_at, finished_at, local_date, minutes, exercise_count, mistakes, status)
select id, gen_random_uuid(), 'lesson', 'sb-1-01', 'simple-bible',
  '2026-12-09T10:00:00Z', '2026-12-09T10:04:00Z', '2026-12-09', 4, 6, 1, 'accepted'
  from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

insert into public.daily_activity (user_id, local_date, minutes, goal_minutes, goal_met)
select id, '2026-12-09', 4, 10, false from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

insert into public.streaks (user_id)
select id from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

insert into public.time_zone_changes (user_id, to_tz)
select id, 'Asia/Yerevan' from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

delete from auth.users where id = '11111111-1111-1111-1111-111111111111';

select is((select count(*)::int from public.profiles
            where user_id = '11111111-1111-1111-1111-111111111111'), 0,
          'R28: deleting the user deletes the profile');
select is((select count(*)::int from public.course_enrollment
            where user_id = '11111111-1111-1111-1111-111111111111'), 0,
          'R28: deleting the user deletes the enrollments');
select is((select count(*)::int from public.lesson_results
            where user_id = '11111111-1111-1111-1111-111111111111'), 0,
          'R28: deleting the user deletes the results');
select is((select count(*)::int from public.daily_activity
            where user_id = '11111111-1111-1111-1111-111111111111'), 0,
          'R28: deleting the user deletes the daily activity');
select is((select count(*)::int from public.streaks
            where user_id = '11111111-1111-1111-1111-111111111111'), 0,
          'R28: deleting the user deletes the streak');
select is((select count(*)::int from public.time_zone_changes
            where user_id = '11111111-1111-1111-1111-111111111111'), 0,
          'R28: deleting the user deletes the time zone changes');

select is(
  (select count(*)::int from public.profiles p
     join public.course_enrollment e using (user_id)
     join public.lesson_results r using (user_id)
     join public.daily_activity d using (user_id)
     join public.streaks s using (user_id)
     join public.time_zone_changes t using (user_id)
    where p.user_id = '22222222-2222-2222-2222-222222222222'),
  1,
  'R28: the other user''s rows are untouched'
);

-- Every user-owned table cascades from auth.users; only blocks_reports.reporter_id and
-- challenges.created_by use ON DELETE SET NULL (R28, D75, docs/privacy.md).
select is(
  (select array_agg(distinct c.conrelid::regclass::text order by c.conrelid::regclass::text)
     from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype = 'c'
      and c.connamespace = 'public'::regnamespace),
  array['blocks_reports', 'challenge_members', 'course_enrollment', 'daily_activity',
        'friendships', 'invites', 'lesson_results', 'profiles', 'push_tickets', 'push_tokens',
        'review_items',
        'social_rate_events', 'streaks', 'support_lamps', 'support_purchases', 'time_zone_changes'],
  'R28: every user table cascades from auth.users'
);

select is(
  (select array_agg(c.conrelid::regclass::text || '.' || a.attname
                    order by c.conrelid::regclass::text, a.attname)
     from pg_constraint c
     join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype = 'n'
      and c.connamespace = 'public'::regnamespace),
  array['blocks_reports.reporter_id', 'challenges.created_by'],
  'R28: only blocks_reports.reporter_id and challenges.created_by use ON DELETE SET NULL'
);

select is(
  (select coalesce(array_agg(c.conrelid::regclass::text order by c.conrelid::regclass::text), '{}')
     from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'auth.users'::regclass
      and c.confdeltype not in ('c', 'n')
      and c.connamespace = 'public'::regnamespace),
  '{}'::text[],
  'R28: no FK to auth.users uses RESTRICT or NO ACTION'
);

select * from finish();
rollback;
