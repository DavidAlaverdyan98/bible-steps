-- Step 4, Task 4.5: challenge invitations order, the challenge rate-limit kind, and clean-up when
-- members' accounts are deleted (R28, R38, D21, D24, D78).
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'c@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated', 'd@test.local');

-- ch1: created by A; A and B joined, C invited.
-- ch2: created by B; B joined, A joined, D invited.
-- ch3: created by C; C joined, D invited.
insert into public.challenges (id, created_by, target_points, starts_at, ends_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111',
   30, now(), now() + interval '7 days'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222',
   20, now(), now() + interval '7 days'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '33333333-3333-3333-3333-333333333333',
   10, now(), now() + interval '7 days');

insert into public.challenge_members (challenge_id, user_id, status, joined_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'joined', now()),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'joined', now()),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'invited', null),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'joined', now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'joined', now()),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '44444444-4444-4444-4444-444444444444', 'invited', null),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '33333333-3333-3333-3333-333333333333', 'joined', now()),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', '44444444-4444-4444-4444-444444444444', 'invited', null);

select col_not_null('public', 'challenge_members', 'invited_at',
  'D78: every member row has invited_at');

select isnt(
  (select invited_at from public.challenge_members
    where challenge_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
      and user_id = '33333333-3333-3333-3333-333333333333'),
  null,
  'D78: invited_at defaults to the time of the invitation');

select lives_ok(
  $$insert into public.social_rate_events (user_id, kind)
    values ('11111111-1111-1111-1111-111111111111', 'challenge')$$,
  'D78: the challenge rate-limit kind is allowed');

select throws_ok(
  $$insert into public.social_rate_events (user_id, kind)
    values ('11111111-1111-1111-1111-111111111111', 'other')$$,
  '23514', null, 'D78: unknown rate-limit kinds are still refused');

select is(
  has_function_privilege('authenticated', 'public.handle_challenge_member_deleted()', 'execute'),
  false,
  'D24: the clean-up trigger function is not callable by clients');

-- RLS on challenges: only joined members read the row; invited and left (even creator) cannot.
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is(
  (select count(*)::int from public.challenges
    where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  0,
  'D24, D78: invited user C cannot read ch1 via PostgREST RLS');

set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select count(*)::int from public.challenges
    where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  1,
  'D24, D78: joined member B reads ch1 via PostgREST RLS');

reset role;
update public.challenge_members
   set status = 'left'
 where challenge_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
   and user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is(
  (select count(*)::int from public.challenges
    where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  0,
  'D24, D78: creator A who left cannot read ch1 via PostgREST RLS');

reset role;
update public.challenge_members
   set status = 'joined'
 where challenge_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
   and user_id = '11111111-1111-1111-1111-111111111111';

-- A (creator of ch1, member of ch2) deletes the account.
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';

select is(
  (select count(*)::int from public.challenge_members
    where challenge_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and status = 'invited'),
  0,
  'R28, D78: deleting the creator cancels the pending invitations');

select results_eq(
  $$select user_id from public.challenge_members
     where challenge_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$,
  'R28, D78: the challenge goes on for the members who joined');

select results_eq(
  $$select user_id, status from public.challenge_members
     where challenge_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' order by user_id$$,
  $$values ('22222222-2222-2222-2222-222222222222'::uuid, 'joined'::text),
           ('44444444-4444-4444-4444-444444444444'::uuid, 'invited'::text)$$,
  'D78: a member who is not the creator leaves the other invitations in place');

-- C (creator and only joined member of ch3) deletes the account.
delete from auth.users where id = '33333333-3333-3333-3333-333333333333';

select is(
  (select count(*)::int from public.challenges where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  0,
  'R28, D78: a challenge with no joined member left is deleted');

select is(
  (select count(*)::int from public.challenge_members
    where challenge_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  0,
  'R28, D78: its invitations go with it');

-- B, the last joined member of ch1, deletes the account: ch1 goes too; ch2 (B created) too.
delete from auth.users where id = '22222222-2222-2222-2222-222222222222';

select is(
  (select count(*)::int from public.challenges),
  0,
  'R28, D78: challenges with nobody joined are gone once the last member deletes the account');

select * from finish();
rollback;
