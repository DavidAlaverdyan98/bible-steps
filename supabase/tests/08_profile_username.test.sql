-- Step 4, Task 4.1: profiles username, avatar_id and challenge_push_muted constraints & RLS
-- (R26, R37, D19, D24, D74).
begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

-- Defaults on new profile rows.
select results_eq(
  $$select username::text, avatar_id, challenge_push_muted
      from public.profiles where user_id = '11111111-1111-1111-1111-111111111111'$$,
  $$values (null::text, null::text, false)$$,
  'R26: new profile starts with null username, null avatar_id, and challenge_push_muted = false');

-- Valid username & avatar save cleanly.
select lives_ok(
  $$update public.profiles set username = 'David_2026', avatar_id = 'sunrise', challenge_push_muted = true
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'D19: valid username and preset avatar are accepted');

-- Case-insensitive uniqueness (citext).
select throws_ok(
  $$update public.profiles set username = 'david_2026'
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '23505', null, 'D19: two users cannot take the same username in different letter case');

-- Same user can change their own letter case.
select lives_ok(
  $$update public.profiles set username = 'DAVID_2026'
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'D74: a user can update their own username letter case');

-- Format constraints (defense in depth).
select throws_ok(
  $$update public.profiles set username = 'ab'
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'D19: username shorter than 3 characters is refused');

select throws_ok(
  $$update public.profiles set username = 'abcdefghijklmnopqrstu'
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'D19: username longer than 20 characters is refused');

select throws_ok(
  $$update public.profiles set username = '.armen'
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'D19: username starting with a dot is refused');

select throws_ok(
  $$update public.profiles set username = 'arm..en'
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'D74: username with consecutive dots is refused');

select throws_ok(
  $$update public.profiles set username = 'bad name'
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'D19: username with spaces is refused');

select throws_ok(
  $$update public.profiles set avatar_id = 'photo.png'
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'R26: only preset avatar IDs are allowed');

-- D24: authenticated client still cannot update profiles directly.
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select throws_ok(
  $$update public.profiles set username = 'hacked'
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'D24: authenticated client cannot update username directly');

select * from finish();
rollback;
