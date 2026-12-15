-- Step 4, Task 4.2: social tables, constraints, RLS, no client writes, and account deletion
-- (R26, R28, R29, R34, R36, R38, R40; D20, D21, D24, D75; docs/privacy.md).
begin;
create extension if not exists pgtap with schema extensions;

select plan(124);

insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'c@test.local');

-- ---------------------------------------------------------------------------------------------
-- Constraints on all 6 social tables (31 assertions).

-- friendships
select throws_ok(
  $$insert into public.friendships (user_a, user_b, status, requested_by)
    values ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',
            'pending', '11111111-1111-1111-1111-111111111111')$$,
  '23514', null, 'D75: self-friendship is refused');

select throws_ok(
  $$insert into public.friendships (user_a, user_b, status, requested_by)
    values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111',
            'pending', '22222222-2222-2222-2222-222222222222')$$,
  '23514', null, 'D75: friendships require user_a < user_b');

select lives_ok(
  $$insert into public.friendships (user_a, user_b, status, requested_by)
    values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
            'pending', '11111111-1111-1111-1111-111111111111')$$,
  'D75: valid pending friendship inserts cleanly');

select throws_ok(
  $$insert into public.friendships (user_a, user_b, status, requested_by)
    values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
            'pending', '22222222-2222-2222-2222-222222222222')$$,
  '23505', null, 'D75: only one friendship row per pair');

select throws_ok(
  $$insert into public.friendships (user_a, user_b, status, requested_by)
    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
            'pending', '22222222-2222-2222-2222-222222222222')$$,
  '23514', null, 'D75: requested_by must be one of the pair');

select throws_ok(
  $$insert into public.friendships (user_a, user_b, status, requested_by, responded_at)
    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
            'pending', '11111111-1111-1111-1111-111111111111', now())$$,
  '23514', null, 'D75: pending friendship must have null responded_at');

select throws_ok(
  $$insert into public.friendships (user_a, user_b, status, requested_by, responded_at)
    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
            'accepted', '11111111-1111-1111-1111-111111111111', null)$$,
  '23514', null, 'D75: accepted friendship requires responded_at');

select throws_ok(
  $$insert into public.friendships (user_a, user_b, status, requested_by, responded_at)
    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
            'declined', '11111111-1111-1111-1111-111111111111', now())$$,
  '23514', null, 'D75: only pending and accepted statuses are allowed');

-- invites
select throws_ok(
  $$insert into public.invites (token_hash, user_id, expires_at)
    values ('raw-code-not-hashed', '11111111-1111-1111-1111-111111111111',
            now() + interval '7 days')$$,
  '23514', null, 'D75: invites refuse raw non-SHA256 tokens');

select lives_ok(
  $$insert into public.invites (token_hash, user_id, expires_at)
    values (repeat('a', 64), '11111111-1111-1111-1111-111111111111',
            now() + interval '7 days')$$,
  'D20: invite with SHA-256 token_hash inserts cleanly');

select throws_ok(
  $$insert into public.invites (token_hash, user_id, expires_at)
    values (repeat('a', 64), '22222222-2222-2222-2222-222222222222',
            now() + interval '7 days')$$,
  '23505', null, 'D75: token_hash is unique');

select throws_ok(
  $$insert into public.invites (token_hash, user_id, expires_at, uses, max_uses)
    values (repeat('b', 64), '11111111-1111-1111-1111-111111111111',
            now() + interval '7 days', 6, 5)$$,
  '23514', null, 'D20: invite uses cannot exceed max_uses');

select throws_ok(
  $$insert into public.invites (token_hash, user_id, expires_at, max_uses)
    values (repeat('c', 64), '11111111-1111-1111-1111-111111111111',
            now() + interval '7 days', 6)$$,
  '23514', null, 'D20: invite max_uses is at most 5');

select throws_ok(
  $$insert into public.invites (token_hash, user_id, created_at, expires_at)
    values (repeat('d', 64), '11111111-1111-1111-1111-111111111111',
            now(), now() - interval '1 minute')$$,
  '23514', null, 'D20: invite expires_at must be after created_at');

-- blocks_reports
select throws_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind)
    values ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',
            'block')$$,
  '23514', null, 'R36: self-block is refused');

select lives_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind)
    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
            'block')$$,
  'R36: valid block inserts cleanly');

select throws_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind)
    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
            'block')$$,
  '23505', null, 'R36: duplicate block for the same pair is refused');

select throws_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind, reason)
    values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
            'block', 'spam')$$,
  '23514', null, 'R36: blocks cannot carry a report reason');

select throws_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind)
    values (null, '22222222-2222-2222-2222-222222222222', 'block')$$,
  '23514', null, 'D75: block rows require a non-null reporter_id');

select throws_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind)
    values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
            'report')$$,
  '23514', null, 'R36: reports require a reason');

select throws_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind, reason)
    values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
            'report', 'made_up_reason')$$,
  '23514', null, 'R36: report reason must be from the fixed list');

select throws_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind, reason, note)
    values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
            'report', 'other', repeat('x', 201))$$,
  '23514', null, 'R36: report note is at most 200 characters');

select lives_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind, reason, note)
    values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
            'report', 'offensive_username', 'short note')$$,
  'R36: valid report inserts cleanly');

select lives_ok(
  $$insert into public.blocks_reports (reporter_id, target_id, kind, reason)
    values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
            'report', 'spam')$$,
  'R36: multiple reports for the same target are allowed');

-- challenges, challenge_members, push_tokens
select throws_ok(
  $$insert into public.challenges (created_by, target_points, starts_at, ends_at)
    values ('11111111-1111-1111-1111-111111111111', 0, now(), now() + interval '7 days')$$,
  '23514', null, 'R38: challenge target_points must be positive');

select throws_ok(
  $$insert into public.challenges (created_by, target_points, starts_at, ends_at)
    values ('11111111-1111-1111-1111-111111111111', 20, now(), now())$$,
  '23514', null, 'D21: challenge ends_at must be after starts_at');

select throws_ok(
  $$insert into public.challenges (created_by, target_points, starts_at, ends_at, status)
    values ('11111111-1111-1111-1111-111111111111', 20, now(), now() + interval '7 days',
            'bogus')$$,
  '23514', null, 'R38: invalid challenge status is refused');

insert into public.challenges (id, created_by, target_points, starts_at, ends_at)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111',
        30, now(), now() + interval '7 days');

select throws_ok(
  $$insert into public.challenge_members (challenge_id, user_id, status, joined_at)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111',
            'joined', null)$$,
  '23514', null, 'D21: joined challenge member requires joined_at');

select throws_ok(
  $$insert into public.challenge_members (challenge_id, user_id, status, joined_at, points)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111',
            'invited', now(), 0)$$,
  '23514', null, 'D21: invited challenge member must have null joined_at');

select throws_ok(
  $$insert into public.challenge_members (challenge_id, user_id, status, joined_at, points)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111',
            'invited', null, 1)$$,
  '23514', null, 'D21: invited challenge member must have 0 points');

select throws_ok(
  $$insert into public.challenge_members (challenge_id, user_id, status, joined_at, points)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111',
            'joined', now(), -1)$$,
  '23514', null, 'D21: challenge member points cannot be negative');

select throws_ok(
  $$insert into public.push_tokens (user_id, token, platform)
    values ('11111111-1111-1111-1111-111111111111', '', 'ios')$$,
  '23514', null, 'R40: empty push token is refused');

select throws_ok(
  $$insert into public.push_tokens (user_id, token, platform)
    values ('11111111-1111-1111-1111-111111111111', 'ExponentPushToken[abc]', 'web')$$,
  '23514', null, 'R40: only ios and android push platforms are allowed');

-- social_rate_events
select throws_ok(
  $$insert into public.social_rate_events (user_id, kind, target_id)
    values ('11111111-1111-1111-1111-111111111111', 'decline', null)$$,
  '23514', null, 'D76: decline rate event requires target_id');

select throws_ok(
  $$insert into public.social_rate_events (user_id, kind, target_id)
    values ('11111111-1111-1111-1111-111111111111', 'cancel',
            '11111111-1111-1111-1111-111111111111')$$,
  '23514', null, 'D76: cancel rate event refuses self target');

select throws_ok(
  $$insert into public.social_rate_events (user_id, kind)
    values ('11111111-1111-1111-1111-111111111111', 'bogus')$$,
  '23514', null, 'D76: invalid rate event kind is refused');

-- ---------------------------------------------------------------------------------------------
-- Seed clean multi-user fixtures for RLS and account-deletion tests.
delete from public.blocks_reports;
delete from public.invites;
delete from public.friendships;
delete from public.challenges;

-- Friendships: (A, B) accepted, (B, C) pending.
insert into public.friendships (user_a, user_b, status, requested_by, responded_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   'accepted', '11111111-1111-1111-1111-111111111111', now()),
  ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333',
   'pending', '22222222-2222-2222-2222-222222222222', null);

-- Invites: one for A, one for B.
insert into public.invites (token_hash, user_id, expires_at) values
  (repeat('1', 64), '11111111-1111-1111-1111-111111111111', now() + interval '7 days'),
  (repeat('2', 64), '22222222-2222-2222-2222-222222222222', now() + interval '7 days');

-- Blocks & reports: A blocks C, B blocks A (to test target deletion), A reports B, B reports A.
insert into public.blocks_reports (reporter_id, target_id, kind, reason, note) values
  ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
   'block', null, null),
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111',
   'block', null, null),
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   'report', 'offensive_username', 'needs review'),
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111',
   'report', 'spam', null);

-- Challenges: ch1 (created by A; members A & B), ch2 (created by B; member B only).
insert into public.challenges (id, created_by, target_points, starts_at, ends_at) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111',
   30, now(), now() + interval '7 days'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222',
   20, now(), now() + interval '7 days');

insert into public.challenge_members (challenge_id, user_id, status, joined_at, points) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'joined', now(), 4),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'joined', now(), 6),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'joined', now(), 2);

-- Push tokens: one for A, one for B.
insert into public.push_tokens (user_id, token, platform) values
  ('11111111-1111-1111-1111-111111111111', 'ExponentPushToken[user-a]', 'ios'),
  ('22222222-2222-2222-2222-222222222222', 'ExponentPushToken[user-b]', 'android');

-- Rate events: A's own event, and B's cooldown targeting A.
insert into public.social_rate_events (user_id, kind, target_id) values
  ('11111111-1111-1111-1111-111111111111', 'search', null),
  ('22222222-2222-2222-2222-222222222222', 'decline', '11111111-1111-1111-1111-111111111111');

create temporary table social_targets (tbl text, col text) on commit drop;
insert into social_targets values
  ('friendships', 'status'),
  ('invites', 'uses'),
  ('blocks_reports', 'note'),
  ('challenges', 'status'),
  ('challenge_members', 'points'),
  ('push_tokens', 'platform'),
  ('social_rate_events', 'kind');
grant select on social_targets to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- anon: sees nothing and cannot write on any social table (30 assertions).
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok(format('select * from public.%I', tbl), '42501', null,
                 'D24: anon cannot read ' || tbl) from social_targets;
select throws_ok(format('insert into public.%I default values', tbl), '42501', null,
                 'D24: anon cannot insert into ' || tbl) from social_targets;
select throws_ok(format('update public.%I set %I = %I', tbl, col, col), '42501', null,
                 'D24: anon cannot update ' || tbl) from social_targets;
select throws_ok(format('delete from public.%I', tbl), '42501', null,
                 'D24: anon cannot delete from ' || tbl) from social_targets;
select throws_ok(format('truncate public.%I', tbl), '42501', null,
                 'D24: anon cannot truncate ' || tbl) from social_targets;

-- ---------------------------------------------------------------------------------------------
-- authenticated: no client writes on any social table (24 assertions).
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select throws_ok(format('insert into public.%I default values', tbl), '42501', null,
                 'D24: authenticated cannot insert into ' || tbl) from social_targets;
select throws_ok(format('update public.%I set %I = %I', tbl, col, col), '42501', null,
                 'D24: authenticated cannot update ' || tbl) from social_targets;
select throws_ok(format('delete from public.%I', tbl), '42501', null,
                 'D24: authenticated cannot delete from ' || tbl) from social_targets;
select throws_ok(format('truncate public.%I', tbl), '42501', null,
                 'D24: authenticated cannot truncate ' || tbl) from social_targets;

-- ---------------------------------------------------------------------------------------------
-- authenticated: RLS read isolation (9 assertions).
select results_eq(
  'select user_a, user_b from public.friendships',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid,
            '22222222-2222-2222-2222-222222222222'::uuid)$$,
  'D24: user A reads only their own friendships');

select results_eq(
  'select user_id from public.invites',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid)$$,
  'D24: user A reads only their own invites');

select results_eq(
  'select distinct reporter_id, count(*)::int from public.blocks_reports group by reporter_id',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, 2)$$,
  'D24: user A reads only blocks and reports they filed, not reports against them');

select results_eq(
  'select id from public.challenges',
  $$values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid)$$,
  'D24: user A reads only challenges they belong to');

select results_eq(
  'select challenge_id, user_id from public.challenge_members',
  $$values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
            '11111111-1111-1111-1111-111111111111'::uuid)$$,
  'D24: user A reads only their own challenge_members row, not other members');

select results_eq(
  'select user_id from public.push_tokens',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid)$$,
  'D24: user A reads only their own push tokens');

select throws_ok(
  'select * from public.social_rate_events',
  '42501', null, 'D24: authenticated cannot read server-only social_rate_events');

set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

select results_eq(
  'select reporter_id, target_id, kind from public.blocks_reports order by kind',
  $$values ('22222222-2222-2222-2222-222222222222'::uuid,
            '11111111-1111-1111-1111-111111111111'::uuid, 'block'),
           ('22222222-2222-2222-2222-222222222222'::uuid,
            '11111111-1111-1111-1111-111111111111'::uuid, 'report')$$,
  'R36: user B sees only rows B filed, not reports filed against B');

select results_eq(
  'select id from public.challenges order by id',
  $$values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid),
           ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid)$$,
  'D24: non-creator member B reads challenges via the challenge_members RLS branch');

set local request.jwt.claims =
  '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';

select results_eq(
  'select user_a, user_b from public.friendships',
  $$values ('22222222-2222-2222-2222-222222222222'::uuid,
            '33333333-3333-3333-3333-333333333333'::uuid)$$,
  'D24: user C reads their friendship from the user_b side only');

select is(
  (select count(*)::int from public.blocks_reports),
  0,
  'R36: blocked user C cannot see that A blocked C');

select is(
  (select count(*)::int from public.challenges
    where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  0,
  'D24: non-member C cannot read challenge by ID');

-- ---------------------------------------------------------------------------------------------
-- service_role writes (1 assertion).
reset role;
set local role service_role;
select lives_ok(
  $$update public.challenge_members set points = 5
     where challenge_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
       and user_id = '11111111-1111-1111-1111-111111111111'$$,
  'R29: service_role (Edge Functions) can write social tables');

-- ---------------------------------------------------------------------------------------------
-- Account deletion cascades & moderation history (9 assertions).
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';

select is(
  (select count(*)::int from public.friendships
    where '11111111-1111-1111-1111-111111111111' in (user_a, user_b)),
  0,
  'R28: deleting A deletes A''s friendships');

select is(
  (select count(*)::int from public.friendships
    where user_a = '22222222-2222-2222-2222-222222222222'
      and user_b = '33333333-3333-3333-3333-333333333333'),
  1,
  'R28: deleting A leaves B-C friendship untouched');

select results_eq(
  'select user_id from public.invites',
  $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$,
  'R28: deleting A deletes A''s invites and keeps B''s');

select results_eq(
  'select user_id from public.push_tokens',
  $$values ('22222222-2222-2222-2222-222222222222'::uuid)$$,
  'R28: deleting A deletes A''s push tokens and keeps B''s');

select is(
  (select count(*)::int from public.challenge_members
    where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'R28: deleting A removes A from challenge_members');

select results_eq(
  $$select c.created_by, m.user_id
      from public.challenges c
      join public.challenge_members m on m.challenge_id = c.id
     where c.id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'$$,
  $$values (null::uuid, '22222222-2222-2222-2222-222222222222'::uuid)$$,
  'R28: deleting creator A nulls created_by while B stays in the challenge');

select is(
  (select count(*)::int from public.blocks_reports where kind = 'block'),
  0,
  'R28: deleting A deletes blocks both created by A and targeting A');

select is(
  (select count(*)::int from public.social_rate_events),
  0,
  'R28: deleting A cascades social_rate_events for both user_id and target_id');

select is(
  (select count(*)::int from public.blocks_reports
    where target_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'R28: deleting A deletes reports targeting A');

select results_eq(
  $$select reporter_id, target_id, kind, reason, note from public.blocks_reports$$,
  $$values (null::uuid, '22222222-2222-2222-2222-222222222222'::uuid,
            'report', 'offensive_username', 'needs review')$$,
  'R28: reports made by A about others are kept with reporter_id set to null');

-- Verify authenticated member B can still read ch1 via RLS after creator A was deleted.
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

select results_eq(
  'select id, created_by from public.challenges where id = ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa''',
  $$values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, null::uuid)$$,
  'R28: authenticated member B still reads ch1 via RLS after creator A is deleted');

-- Verify deleting target B also cascades a remaining block targeting B.
reset role;
insert into public.blocks_reports (reporter_id, target_id, kind) values
  ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'block');
delete from auth.users where id = '22222222-2222-2222-2222-222222222222';
select is(
  (select count(*)::int from public.blocks_reports where kind = 'block'),
  0,
  'R28: deleting target B deletes C''s block targeting B');

select * from finish();
rollback;
