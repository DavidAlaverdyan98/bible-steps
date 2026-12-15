-- Step 4, Task 4.4: get_friend_requests() and get_blocked_users() security, field surface,
-- pending-only requests, both directions, blocking (R34, R35, R36, D24, D75, D77).
begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

-- ---------------------------------------------------------------------------------------------
-- Function security metadata & privileges (7 assertions per function).

select is(
  (select p.pronargs::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_friend_requests'),
  0,
  'D77: get_friend_requests() accepts no user-id parameter');
select is(
  (select p.prosecdef from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_friend_requests'),
  true,
  'D77: get_friend_requests() is SECURITY DEFINER');
select is(
  (select 'search_path=""' = any(coalesce(p.proconfig, '{}'::text[])) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_friend_requests'),
  true,
  'D77: get_friend_requests() fixes search_path to empty string');
select is(
  has_function_privilege('anon', 'public.get_friend_requests()', 'EXECUTE'),
  false,
  'D24: anon cannot execute get_friend_requests()');
select is(
  has_function_privilege('public', 'public.get_friend_requests()', 'EXECUTE'),
  false,
  'D24: public cannot execute get_friend_requests()');
select is(
  has_function_privilege('authenticated', 'public.get_friend_requests()', 'EXECUTE'),
  true,
  'R34: authenticated can execute get_friend_requests()');
select is(
  (select array_agg(name order by ord)
     from pg_proc p,
          unnest(p.proargnames, p.proargmodes) with ordinality as cols(name, mode, ord)
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'get_friend_requests'
      and cols.mode = 't'),
  array['user_id', 'username', 'avatar_id', 'direction'],
  'R35: get_friend_requests() exposes only user_id, username, avatar_id and direction');

select is(
  (select p.pronargs::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_blocked_users'),
  0,
  'D77: get_blocked_users() accepts no user-id parameter');
select is(
  (select p.prosecdef from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_blocked_users'),
  true,
  'D77: get_blocked_users() is SECURITY DEFINER');
select is(
  (select 'search_path=""' = any(coalesce(p.proconfig, '{}'::text[])) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'get_blocked_users'),
  true,
  'D77: get_blocked_users() fixes search_path to empty string');
select is(
  has_function_privilege('anon', 'public.get_blocked_users()', 'EXECUTE'),
  false,
  'D24: anon cannot execute get_blocked_users()');
select is(
  has_function_privilege('public', 'public.get_blocked_users()', 'EXECUTE'),
  false,
  'D24: public cannot execute get_blocked_users()');
select is(
  has_function_privilege('authenticated', 'public.get_blocked_users()', 'EXECUTE'),
  true,
  'R36: authenticated can execute get_blocked_users()');
select is(
  (select array_agg(name order by ord)
     from pg_proc p,
          unnest(p.proargnames, p.proargmodes) with ordinality as cols(name, mode, ord)
    where p.pronamespace = 'public'::regnamespace
      and p.proname = 'get_blocked_users'
      and cols.mode = 't'),
  array['user_id', 'username', 'avatar_id'],
  'R36: get_blocked_users() exposes only user_id, username and avatar_id');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  'select * from public.get_friend_requests()',
  '42501', null, 'D24: anon calling get_friend_requests() is refused');
select throws_ok(
  'select * from public.get_blocked_users()',
  '42501', null, 'D24: anon calling get_blocked_users() is refused');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Fixtures: E (1111) < A (2222) < B (3333) < C (4444) < D (5555).
--   (E, A) pending, requested by E  -> incoming for A, outgoing for E
--   (A, C) pending, requested by A  -> outgoing for A, incoming for C
--   (A, B) accepted                 -> never a request
insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'e@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'a@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'b@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated', 'c@test.local'),
  ('55555555-5555-5555-5555-555555555555', 'authenticated', 'authenticated', 'd@test.local');

update public.profiles set username = 'E_Asker', avatar_id = 'star'
 where user_id = '11111111-1111-1111-1111-111111111111';
update public.profiles set username = 'A_Caller', avatar_id = 'sunrise'
 where user_id = '22222222-2222-2222-2222-222222222222';
update public.profiles set username = 'B_Friend', avatar_id = 'hills'
 where user_id = '33333333-3333-3333-3333-333333333333';
update public.profiles set username = 'C_Asked', avatar_id = 'leaf'
 where user_id = '44444444-4444-4444-4444-444444444444';
update public.profiles set username = 'D_Other', avatar_id = 'moon'
 where user_id = '55555555-5555-5555-5555-555555555555';

insert into public.friendships (user_a, user_b, status, requested_by, responded_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   'pending', '11111111-1111-1111-1111-111111111111', null),
  ('22222222-2222-2222-2222-222222222222', '44444444-4444-4444-4444-444444444444',
   'pending', '22222222-2222-2222-2222-222222222222', null),
  ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333',
   'accepted', '22222222-2222-2222-2222-222222222222', now());

-- ---------------------------------------------------------------------------------------------
-- Requests: pending only, both directions, from both sides of the pair (4 assertions).
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select results_eq(
  'select user_id, username, avatar_id, direction from public.get_friend_requests()',
  $$values
    ('11111111-1111-1111-1111-111111111111'::uuid, 'E_Asker', 'star', 'incoming'),
    ('44444444-4444-4444-4444-444444444444'::uuid, 'C_Asked', 'leaf', 'outgoing')$$,
  'R34: get_friend_requests() lists pending requests both ways and never accepted friends');

set local request.jwt.claims =
  '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
select results_eq(
  'select user_id, direction from public.get_friend_requests()',
  $$values ('22222222-2222-2222-2222-222222222222'::uuid, 'incoming')$$,
  'R34: the asked person sees the request as incoming');

set local request.jwt.claims =
  '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}';
select is(
  (select count(*)::int from public.get_friend_requests()),
  0,
  'R34: a user sees no one else''s requests');

set local request.jwt.claims = '{"role":"authenticated"}';
select is(
  (select count(*)::int from public.get_friend_requests()),
  0,
  'D77: no auth.uid() returns no requests');

-- ---------------------------------------------------------------------------------------------
-- Blocking hides requests in both directions (2 assertions).
reset role;
insert into public.blocks_reports (reporter_id, target_id, kind) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 'block');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select results_eq(
  'select user_id from public.get_friend_requests()',
  $$values ('44444444-4444-4444-4444-444444444444'::uuid)$$,
  'R36: a request from someone who blocked me is hidden');

set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is(
  (select count(*)::int from public.get_friend_requests()),
  0,
  'R36: a request to someone I blocked is hidden');

-- ---------------------------------------------------------------------------------------------
-- Blocked users: only people I blocked, never who blocked me; reports don't count (4 assertions).
reset role;
insert into public.blocks_reports (reporter_id, target_id, kind) values
  ('22222222-2222-2222-2222-222222222222', '55555555-5555-5555-5555-555555555555', 'block');
insert into public.blocks_reports (reporter_id, target_id, kind, reason) values
  ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333',
   'report', 'spam');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select results_eq(
  'select user_id, username, avatar_id from public.get_blocked_users()',
  $$values ('55555555-5555-5555-5555-555555555555'::uuid, 'D_Other', 'moon')$$,
  'R36: get_blocked_users() lists the people I blocked, not who blocked me, not reports');

set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select results_eq(
  'select user_id from public.get_blocked_users()',
  $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$,
  'R36: the blocker sees their own block');

set local request.jwt.claims =
  '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}';
select is(
  (select count(*)::int from public.get_blocked_users()),
  0,
  'R36: a blocked user never learns who blocked them');

set local request.jwt.claims = '{"role":"authenticated"}';
select is(
  (select count(*)::int from public.get_blocked_users()),
  0,
  'D77: no auth.uid() returns no blocked users');

select * from finish();
rollback;
