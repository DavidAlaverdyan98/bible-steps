-- Step 4, Task 4.2: get_friends() security, R35 field surface, bidirectional blocking (R36),
-- and D71 streak freshness / travel protection (R10, R11, R13, D3, D50, D71, D75).
begin;
create extension if not exists pgtap with schema extensions;

select plan(29);

-- ---------------------------------------------------------------------------------------------
-- Function security metadata & privileges (8 assertions).

select is(
  (select p.pronargs::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_friends'),
  0,
  'D75: get_friends() accepts no user-id parameter');

select is(
  (select p.prosecdef from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_friends'),
  true,
  'D75: get_friends() is SECURITY DEFINER');

select is(
  (select 'search_path=""' = any(coalesce(p.proconfig, '{}'::text[])) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_friends'),
  true,
  'D75: get_friends() fixes search_path to empty string');

select is(
  has_function_privilege('anon', 'public.get_friends()', 'EXECUTE'),
  false,
  'D24: anon cannot execute get_friends()');

select is(
  has_function_privilege('public', 'public.get_friends()', 'EXECUTE'),
  false,
  'D24: public cannot execute get_friends()');

select is(
  has_function_privilege('authenticated', 'public.get_friends()', 'EXECUTE'),
  true,
  'R35: authenticated can execute get_friends()');

select is(
  (select array_agg(name order by ord)
     from pg_proc p,
          unnest(p.proargnames, p.proargmodes) with ordinality as cols(name, mode, ord)
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'get_friends'
      and cols.mode = 't'),
  array['friend_id', 'username', 'avatar_id', 'current_streak', 'active_course_ids', 'supporter'],
  'R35, D92: get_friends() exposes only the five R35 fields and the supporter badge flag');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  'select * from public.get_friends()',
  '42501', null, 'D24: anon calling get_friends() is refused');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Fixtures:
--   E (1111...) < A (2222...) < B (3333...) < C (4444...) < D (5555...)
-- So A is user_b in (E, A) and user_a in (A, B), testing both sides of friendships.
insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'e@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'a@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'b@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated', 'c@test.local'),
  ('55555555-5555-5555-5555-555555555555', 'authenticated', 'authenticated', 'd@test.local');

update public.profiles
   set username = 'E_Friend', avatar_id = 'star', time_zone = 'UTC', daily_goal_minutes = 15
 where user_id = '11111111-1111-1111-1111-111111111111';
update public.profiles
   set username = 'A_Caller', avatar_id = 'sunrise', time_zone = 'UTC', daily_goal_minutes = 10
 where user_id = '22222222-2222-2222-2222-222222222222';
update public.profiles
   set username = 'B_Friend', avatar_id = 'hills', time_zone = 'UTC', daily_goal_minutes = 20
 where user_id = '33333333-3333-3333-3333-333333333333';
update public.profiles
   set username = 'C_Pending', avatar_id = 'leaf', time_zone = 'UTC'
 where user_id = '44444444-4444-4444-4444-444444444444';
update public.profiles
   set username = 'D_Stranger', avatar_id = 'moon', time_zone = 'UTC'
 where user_id = '55555555-5555-5555-5555-555555555555';

-- Active and inactive courses for B; none for E.
insert into public.course_enrollment (user_id, course_id, added_at, active, current_lesson_id) values
  ('33333333-3333-3333-3333-333333333333', 'simple-bible', '2026-12-01T00:00:00Z', true, 'sb-1-02'),
  ('33333333-3333-3333-3333-333333333333', 'deeper-bible', '2026-12-02T00:00:00Z', true, 'db-1-01'),
  ('33333333-3333-3333-3333-333333333333', 'apologetics', '2026-12-03T00:00:00Z', false, 'ap-1-01');

-- Streaks: B studied today (streak 7), E studied yesterday (streak 3).
insert into public.streaks (user_id, current, longest, grace_days, last_goal_date) values
  ('33333333-3333-3333-3333-333333333333', 7, 12, 0, (now() at time zone 'UTC')::date),
  ('11111111-1111-1111-1111-111111111111', 3, 5, 0, (now() at time zone 'UTC')::date - 1);

-- Friendships: (E, A) accepted, (A, B) accepted, (A, C) pending; D has none.
insert into public.friendships (user_a, user_b, status, requested_by, responded_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   'accepted', '11111111-1111-1111-1111-111111111111', now()),
  ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333',
   'accepted', '22222222-2222-2222-2222-222222222222', now()),
  ('22222222-2222-2222-2222-222222222222', '44444444-4444-4444-4444-444444444444',
   'pending', '22222222-2222-2222-2222-222222222222', null);

-- ---------------------------------------------------------------------------------------------
-- Accepted friends & active courses (2 assertions).
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

select results_eq(
  'select friend_id, username, avatar_id, current_streak, active_course_ids from public.get_friends()',
  $$values
    ('33333333-3333-3333-3333-333333333333'::uuid, 'B_Friend', 'hills', 7,
     array['simple-bible', 'deeper-bible']),
    ('11111111-1111-1111-1111-111111111111'::uuid, 'E_Friend', 'star', 3,
     '{}'::text[])$$,
  'R35: get_friends() returns accepted friends from both sides with active courses only');

set local request.jwt.claims =
  '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';

select is(
  (select count(*)::int from public.get_friends()),
  0,
  'R34: pending friend C sees no friends in get_friends()');

-- ---------------------------------------------------------------------------------------------
-- Bidirectional blocking (5 assertions).
reset role;
insert into public.blocks_reports (reporter_id, target_id, kind) values
  ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 'block');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select results_eq(
  'select friend_id from public.get_friends()',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid)$$,
  'R36: when A blocks B, B is hidden from A''s get_friends()');

set local request.jwt.claims =
  '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is(
  (select count(*)::int from public.get_friends()),
  0,
  'R36: when A blocks B, A is also hidden from B''s get_friends()');

reset role;
delete from public.blocks_reports;
insert into public.blocks_reports (reporter_id, target_id, kind) values
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'block');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select results_eq(
  'select friend_id from public.get_friends()',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid)$$,
  'R36: when B blocks A, B is hidden from A''s get_friends()');

set local request.jwt.claims =
  '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is(
  (select count(*)::int from public.get_friends()),
  0,
  'R36: when B blocks A, A is hidden from B''s get_friends()');

reset role;
delete from public.blocks_reports;
insert into public.blocks_reports (reporter_id, target_id, kind, reason) values
  ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333',
   'report', 'spam');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select count(*)::int from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  1,
  'R36: a report without a block does not hide the friend');

-- ---------------------------------------------------------------------------------------------
-- D71 current_streak freshness & travel protection (9 assertions).
reset role;
delete from public.blocks_reports;

-- 1) Studied today -> keeps streak.
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  7,
  'D71: friend who studied today shows current streak');

-- 2) Studied yesterday -> today not ended yet, keeps streak.
reset role;
update public.streaks set last_goal_date = (now() at time zone 'UTC')::date - 1
 where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  7,
  'D71: friend who studied yesterday keeps streak until today ends');

-- 3) Last studied 2 days ago, no protected yesterday -> decays to 0 (no grace days).
reset role;
update public.streaks set last_goal_date = (now() at time zone 'UTC')::date - 2
 where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  0,
  'D71: stale streak with missed yesterday decays to 0 (no grace days)');

-- 4) Last studied 2 days ago, yesterday was protected (travel) -> keeps streak.
reset role;
insert into public.daily_activity
  (user_id, local_date, minutes, sessions, goal_minutes, goal_met, protected)
values ('33333333-3333-3333-3333-333333333333', (now() at time zone 'UTC')::date - 1,
        0, 0, 20, false, true);
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  7,
  'R13: protected travel day yesterday keeps friend''s streak');

-- 5) Second unused protected day within 7 days -> decays to 0 (D50).
reset role;
insert into public.daily_activity
  (user_id, local_date, minutes, sessions, goal_minutes, goal_met, protected)
values ('33333333-3333-3333-3333-333333333333', (now() at time zone 'UTC')::date - 5,
        0, 0, 20, false, true);
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  0,
  'D50: a second protected day within 7 days does not protect the streak');

-- 5b) A protected day within [T - 7, T - 2] that was studied (sessions >= 1) did not spend the
-- protection cooldown, so yesterday's unused protected day still keeps the streak (D50).
reset role;
update public.daily_activity
   set minutes = 5, sessions = 1
 where user_id = '33333333-3333-3333-3333-333333333333'
   and local_date = (now() at time zone 'UTC')::date - 5;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  7,
  'D50: a studied protected day in [T-7, T-2] does not consume travel protection');

-- 6) Earlier unused protected day 7 days before yesterday (T - 8) -> allowed (D50).
reset role;
update public.daily_activity
   set local_date = (now() at time zone 'UTC')::date - 8,
       minutes = 0,
       sessions = 0
 where user_id = '33333333-3333-3333-3333-333333333333'
   and local_date = (now() at time zone 'UTC')::date - 5;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  7,
  'D50: a protected day 7 days after the previous one still protects the streak');

-- 7) Last studied 3 days ago -> decays to 0 even with yesterday protected.
reset role;
update public.streaks set last_goal_date = (now() at time zone 'UTC')::date - 3
 where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  0,
  'D71: last streak day 3+ days ago always decays to 0');

-- 8) Friend with no streaks row -> returns 0.
reset role;
delete from public.streaks where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  0,
  'D71: friend without a streaks row has current_streak = 0');

-- 9–10) Friend's saved time zone determines their local "today" (D2).
-- Pacific/Kiritimati (UTC+14) and Pacific/Niue (UTC-11) are 25 hours apart, so their local dates
-- differ at every instant of the day.
reset role;
delete from public.daily_activity where user_id = '33333333-3333-3333-3333-333333333333';
update public.profiles set time_zone = 'Pacific/Kiritimati'
 where user_id = '33333333-3333-3333-3333-333333333333';
insert into public.streaks (user_id, current, longest, grace_days, last_goal_date)
values ('33333333-3333-3333-3333-333333333333', 9, 9, 0,
        (now() at time zone 'Pacific/Kiritimati')::date - 2);
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  0,
  'D2: friend in UTC+14 with last_goal_date two local days ago decays to 0');

reset role;
update public.profiles set time_zone = 'Pacific/Niue'
 where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  9,
  'D2: same last_goal_date in UTC-11 is still yesterday or today, keeping streak 9');

-- 11–13) Null, empty, or Postgres-unrecognised time_zone falls back to UTC without failing
-- get_friends() for other friends.
reset role;
update public.streaks set last_goal_date = (now() at time zone 'UTC')::date
 where user_id = '33333333-3333-3333-3333-333333333333';

update public.profiles set time_zone = null
 where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  9,
  'D75: null time_zone falls back cleanly to UTC');

reset role;
update public.profiles set time_zone = ''
 where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  9,
  'D75: empty time_zone falls back cleanly to UTC without breaking get_friends()');

reset role;
update public.profiles set time_zone = 'Invalid/Zone'
 where user_id = '33333333-3333-3333-3333-333333333333';
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select current_streak from public.get_friends()
    where friend_id = '33333333-3333-3333-3333-333333333333'),
  9,
  'D75: unrecognised time_zone falls back cleanly to UTC without breaking get_friends()');

select * from finish();
rollback;
