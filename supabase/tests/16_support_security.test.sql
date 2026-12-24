-- D92 support tables: who can read and write what (R26, R28, D24).
-- Each user reads only their own purchases and lamps, never the store's purchase or order ID,
-- and no client can write; one user trying another's rows gets nothing.
begin;
create extension if not exists pgtap with schema extensions;

select plan(30);

insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id, order_id) values
  ('11111111-1111-1111-1111-111111111111', 'google', false, 'monthly', 'supporter', 'monthly-5',
   'active', now() + interval '20 days', 'token-a', 'GPA.0001'),
  ('22222222-2222-2222-2222-222222222222', 'apple', false, 'monthly', 'supporter.monthly.10',
   'supporter.monthly.10', 'active', now() + interval '20 days', '2000000000000002', '2000000000000002');

insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
select p.user_id, p.id, case p.store when 'google' then 'pomegranate' else 'apricot' end,
       now() - interval '10 days', p.paid_until
  from public.support_purchases p;

-- ---------------------------------------------------------------------------------------------
-- Privileges, read from the catalog.
select is(
  (select array_agg(c order by c) from unnest(array['store_purchase_id', 'order_id']) c
    where has_column_privilege('authenticated', 'public.support_purchases', c, 'SELECT')),
  null,
  'D92: clients hold no read privilege on the store''s purchase ID or order ID'
);

select is(
  has_column_privilege('authenticated', 'public.support_purchases', 'paid_until', 'SELECT'),
  true,
  'D92: clients may read their purchase''s status columns'
);

select is(
  (select coalesce(array_agg(distinct (table_name || ' ' || privilege_type)), '{}')
     from information_schema.role_column_grants
    where table_schema = 'public'
      and table_name in ('support_purchases', 'support_lamps')
      and grantee in ('anon', 'authenticated')
      and privilege_type <> 'SELECT'),
  '{}'::text[],
  'D24: no client column privilege but SELECT on the support tables'
);

select is(
  has_function_privilege('authenticated', 'public.get_support_status()', 'EXECUTE'),
  true, 'D92: signed-in users can read their support status');
select is(
  has_function_privilege('anon', 'public.get_support_status()', 'EXECUTE'),
  false, 'D24: anon can''t call get_support_status()');
select is(
  has_function_privilege('authenticated', 'public.support_counts_test_purchases()', 'EXECUTE'),
  false, 'D24: clients can''t call support_counts_test_purchases()');
select is(
  has_function_privilege('service_role', 'public.support_counts_test_purchases()', 'EXECUTE'),
  true, 'D92: Edge Functions can ask whether test purchases count');
select is(
  (select count(*)::int from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('support_purchases_before_write', 'support_purchases_mark_replaced',
                      'support_lamps_before_write')
      and (has_function_privilege('authenticated', oid, 'EXECUTE')
           or has_function_privilege('anon', oid, 'EXECUTE'))),
  0,
  'D24: clients can''t call the support trigger functions');

-- ---------------------------------------------------------------------------------------------
-- Anonymous: nothing.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok('select user_id from public.support_purchases', '42501', null,
                 'D24: anon can''t read support_purchases');
select throws_ok('select user_id from public.support_lamps', '42501', null,
                 'D24: anon can''t read support_lamps');
select throws_ok('select * from public.get_support_status()', '42501', null,
                 'D24: anon can''t read a support status');

-- ---------------------------------------------------------------------------------------------
-- User A: own rows only, no IDs, no writes, and B's rows stay out of reach.
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select results_eq(
  'select user_id, store, plan_id from public.support_purchases',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, 'google', 'monthly-5')$$,
  'D92: user A reads only their own purchase');
select results_eq(
  'select user_id, lamp_id from public.support_lamps',
  $$values ('11111111-1111-1111-1111-111111111111'::uuid, 'pomegranate')$$,
  'D92: user A reads only their own lamps');
select is(
  (select count(*)::int from public.support_purchases
    where user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'D92: user A can''t read user B''s purchase by asking for it');
select throws_ok('select store_purchase_id from public.support_purchases', '42501', null,
                 'D92: user A can''t read even their own store purchase ID');
select throws_ok('select order_id from public.support_purchases', '42501', null,
                 'D92: user A can''t read even their own order ID');
select throws_ok('select * from public.support_purchases', '42501', null,
                 'D92: select * is refused, because it would include the IDs');
select is(
  (select store from public.get_support_status()), 'google',
  'D92: get_support_status() answers for the caller only (A: Google)');

select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id,
      status, paid_until, store_purchase_id)
    values ('11111111-1111-1111-1111-111111111111', 'google', false, 'monthly', 'supporter',
      'monthly-500', 'active', now() + interval '1 year', 'forged')$$,
  '42501', null, 'D24: user A can''t add a purchase for themselves');
select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id,
      status, paid_until, store_purchase_id)
    values ('22222222-2222-2222-2222-222222222222', 'google', false, 'monthly', 'supporter',
      'monthly-1', 'refunded', now(), 'forged-b')$$,
  '42501', null, 'D24: user A can''t add a purchase for user B');
select throws_ok(
  $$update public.support_purchases set paid_until = now() + interval '10 years'$$,
  '42501', null, 'D24: user A can''t extend their own purchase');
select throws_ok(
  $$update public.support_purchases set status = 'refunded'
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'D24: user A can''t change user B''s purchase');
select throws_ok(
  $$delete from public.support_purchases
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'D24: user A can''t delete user B''s purchase');
select throws_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select '11111111-1111-1111-1111-111111111111', 1, 'olive', now() + interval '1 year',
           now() + interval '2 years'$$,
  '42501', null, 'D24: user A can''t give themselves a lamp');
select throws_ok(
  $$update public.support_lamps set lamp_id = 'olive'
     where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'D24: user A can''t change user B''s lamps');
select throws_ok(
  $$delete from public.support_lamps where user_id = '22222222-2222-2222-2222-222222222222'$$,
  '42501', null, 'D24: user A can''t delete user B''s lamps');

-- User B, from the other side.
set local request.jwt.claims =
  '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

select results_eq(
  'select user_id, store from public.support_purchases',
  $$values ('22222222-2222-2222-2222-222222222222'::uuid, 'apple')$$,
  'D92: user B reads only their own purchase');
select is(
  (select count(*)::int from public.support_lamps
    where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'D92: user B can''t read user A''s lamps by asking for them');

-- ---------------------------------------------------------------------------------------------
-- R28: deleting the account deletes the purchases and the lamps (D92: the app warns first).
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';

select is(
  (select count(*)::int from public.support_purchases
    where user_id = '11111111-1111-1111-1111-111111111111')
  + (select count(*)::int from public.support_lamps
      where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'R28: deleting user A deletes their support purchases and lamps');
select is(
  (select count(*)::int from public.support_purchases
    where user_id = '22222222-2222-2222-2222-222222222222')
  + (select count(*)::int from public.support_lamps
      where user_id = '22222222-2222-2222-2222-222222222222'),
  2,
  'R28: user B''s purchase and lamp stay');

select * from finish();
rollback;
