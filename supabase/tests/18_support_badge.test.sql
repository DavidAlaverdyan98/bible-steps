-- D92, Step 3: who can see the supporter badge (R26, R35, D24).
-- Two friends, A (a supporter) and B. Others get one boolean, true only while A is an active
-- supporter AND turned the badge on; never the amount, plan, dates or purchases.
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');
update public.profiles set username = 'A_Supporter', time_zone = 'UTC'
 where user_id = '11111111-1111-1111-1111-111111111111';
update public.profiles set username = 'B_Friend', time_zone = 'UTC'
 where user_id = '22222222-2222-2222-2222-222222222222';
insert into public.friendships (user_a, user_b, status, requested_by, responded_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   'accepted', '11111111-1111-1111-1111-111111111111', now());
insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id, order_id) values
  ('11111111-1111-1111-1111-111111111111', 'google', false, 'monthly', 'supporter', 'monthly-5',
   'active', now() + interval '20 days', 'token-a', 'GPA.0001');

-- ---------------------------------------------------------------------------------------------
-- Privileges.
select is(
  (select show_supporter_badge from public.profiles
    where user_id = '11111111-1111-1111-1111-111111111111'),
  false, 'D92: the badge setting is off by default');
select is(
  has_function_privilege('authenticated', 'public.shows_supporter_badge(uuid)', 'EXECUTE'),
  false, 'D92: clients can''t ask about anyone''s badge directly');
select is(
  has_function_privilege('authenticated', 'public.is_active_supporter(uuid)', 'EXECUTE'),
  false, 'D92: clients can''t ask whether anyone is a supporter');
select is(
  has_function_privilege('anon', 'public.shows_supporter_badge(uuid)', 'EXECUTE'),
  false, 'D24: anon can''t ask about badges');
select is(
  has_column_privilege('authenticated', 'public.profiles', 'show_supporter_badge', 'UPDATE'),
  false, 'D24: no client can write the badge setting (only update-profile)');

-- ---------------------------------------------------------------------------------------------
-- Setting off: B sees no badge.
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select supporter from public.get_friends()), false,
  'D92: setting off: a friend sees no badge');
reset role;

-- Setting on: B sees it.
update public.profiles set show_supporter_badge = true
 where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select supporter from public.get_friends()), true,
  'D92: setting on and active support: a friend sees the badge');

-- B can't read A's amount, plan, dates or purchases, nor A's profile.
select is(
  (select count(*)::int from public.support_purchases
    where user_id = '11111111-1111-1111-1111-111111111111'),
  0, 'D92: a friend can''t read another person''s purchases (amount, plan, dates)');
select is(
  (select count(*)::int from public.support_lamps
    where user_id = '11111111-1111-1111-1111-111111111111'),
  0, 'D92: a friend can''t read another person''s lamps');
select is(
  (select count(*)::int from public.profiles
    where user_id = '11111111-1111-1111-1111-111111111111'),
  0, 'D92: a friend can''t read another person''s badge setting');
select is(
  (select is_supporter from public.get_support_status()), false,
  'D92: get_support_status() answers only for the caller');

-- B can't change A's setting, nor make themselves a supporter.
select throws_ok(
  $$update public.profiles set show_supporter_badge = false
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  '42501', null, 'D24: a user can''t change another person''s badge setting');
select throws_ok(
  $$update public.profiles set show_supporter_badge = true
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'D24: a user can''t write even their own setting directly');
select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id,
      status, paid_until, store_purchase_id, order_id)
    values ('22222222-2222-2222-2222-222222222222', 'google', false, 'monthly', 'supporter',
      'monthly-1', 'active', now() + interval '30 days', 'fake', 'fake')$$,
  '42501', null, 'D92: a user can''t make themselves a supporter');
select throws_ok(
  $$select public.shows_supporter_badge('11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'D92: a user can''t probe someone''s badge');
reset role;

-- A sees their own setting in their status.
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is(
  (select badge_visible from public.get_support_status()), true,
  'D92: get_support_status() returns the caller''s own badge setting');
reset role;

-- Support ended: the badge disappears for everyone; the setting is kept.
update public.support_purchases set paid_until = now() - interval '1 day', status = 'expired'
 where user_id = '11111111-1111-1111-1111-111111111111';
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is(
  (select supporter from public.get_friends()), false,
  'D92: support ended: nobody sees the badge');
reset role;
select is(
  (select show_supporter_badge from public.profiles
    where user_id = '11111111-1111-1111-1111-111111111111'),
  true, 'D92: support ended: the setting is kept');

-- A test purchase never shows a badge where test purchases don't count.
insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id, order_id) values
  ('11111111-1111-1111-1111-111111111111', 'google', true, 'monthly', 'supporter', 'monthly-3',
   'active', now() + interval '20 days', 'token-test', 'GPA.0002');
update admin.support_settings set count_test_purchases = false;
select is(
  public.shows_supporter_badge('11111111-1111-1111-1111-111111111111'), false,
  'D92: a test purchase shows no badge where test purchases don''t count');
update admin.support_settings set count_test_purchases = true;
select is(
  public.shows_supporter_badge('11111111-1111-1111-1111-111111111111'), true,
  'D92: on the dev project a test purchase shows the badge');

select * from finish();
rollback;
