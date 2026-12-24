-- D92 support rules in the database: one purchase per store ID, plan changes, test purchases,
-- what get_support_status() answers, and one lamp per paid period across both stores.
begin;
create extension if not exists pgtap with schema extensions;

select plan(45);

insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'c@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated', 'd@test.local');

-- A helper for this test only: the caller's status as one text row.
create function pg_temp.status_of(uid uuid)
returns text
language plpgsql
as $$
declare
  answer text;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select concat_ws(' ', s.is_supporter::text, coalesce(s.store, '-'), coalesce(s.plan_id, '-'),
                   s.is_cancelled::text, array_to_string(s.lamps, ','))
    into answer
    from public.get_support_status() s;
  execute 'reset role';
  return answer;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Shape: product and plan IDs only, no price.
select hasnt_column('public', 'support_purchases', 'price', 'D92: no price is stored');
select is(
  (select count(*)::int from information_schema.columns
    where table_schema = 'public' and table_name = 'support_purchases'
      and (column_name like '%price%' or column_name like '%amount%' or column_name like '%currency%')),
  0, 'D92: no price, amount or currency column');

-- ---------------------------------------------------------------------------------------------
-- The store's purchase ID is unique within a store.
insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id) values
  ('11111111-1111-1111-1111-111111111111', 'google', false, 'monthly', 'supporter', 'monthly-1',
   'active', now() + interval '30 days', 'tok-1');

select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id,
      status, paid_until, store_purchase_id)
    values ('22222222-2222-2222-2222-222222222222', 'google', false, 'monthly', 'supporter',
      'monthly-1', 'active', now() + interval '30 days', 'tok-1')$$,
  '23505', null, 'D92: the same Google purchase can''t be saved twice, even for another user');
select lives_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, status,
      store_purchase_id)
    values ('22222222-2222-2222-2222-222222222222', 'apple', false, 'once', 'gift_10', 'active',
      'tok-1')$$,
  'D92: the same ID in the other store is a different purchase');

-- Shape rules.
select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, status,
      store_purchase_id)
    values ('22222222-2222-2222-2222-222222222222', 'amazon', false, 'once', 'gift_10', 'active',
      'x1')$$,
  '23514', null, 'D92: only google and apple');
select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, status,
      store_purchase_id)
    values ('22222222-2222-2222-2222-222222222222', 'google', false, 'monthly', 'supporter',
      'active', 'x2')$$,
  '23514', null, 'D92: a monthly purchase names its plan');
select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, status,
      paid_until, store_purchase_id)
    values ('22222222-2222-2222-2222-222222222222', 'google', false, 'once', 'gift_10', 'active',
      now() + interval '30 days', 'x3')$$,
  '23514', null, 'D92: a one-time gift has no paid-until date');
select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, status,
      store_purchase_id)
    values ('22222222-2222-2222-2222-222222222222', 'google', false, 'once', 'gift_10',
      'cancelled', 'x4')$$,
  '23514', null, 'D92: a one-time gift is paid, pending or refunded, never cancelled');
select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id,
      status, store_purchase_id)
    values ('22222222-2222-2222-2222-222222222222', 'google', false, 'monthly', 'supporter',
      'monthly-1', 'active', 'x5')$$,
  '23514', null, 'D92: an active monthly purchase has a paid-until date');

-- ---------------------------------------------------------------------------------------------
-- get_support_status(): A has a real Google plan.
select is(pg_temp.status_of('11111111-1111-1111-1111-111111111111'),
          'true google monthly-1 false ',
          'D92: a real active Google plan makes a supporter');
select is(pg_temp.status_of('22222222-2222-2222-2222-222222222222'),
          'false - - false ',
          'D92: a one-time gift gives no badge (only a thank-you)');
select is(pg_temp.status_of('33333333-3333-3333-3333-333333333333'),
          'false - - false ',
          'D92: someone who never paid is not a supporter and has no lamps');

-- Cancelled: still a supporter until paid-until.
update public.support_purchases set status = 'cancelled' where store_purchase_id = 'tok-1'
   and store = 'google';
select is(pg_temp.status_of('11111111-1111-1111-1111-111111111111'),
          'true google monthly-1 true ',
          'D92: a cancelled plan keeps the badge until the paid period ends');
update public.support_purchases set paid_until = now() - interval '1 second'
 where store_purchase_id = 'tok-1' and store = 'google';
select is(pg_temp.status_of('11111111-1111-1111-1111-111111111111'),
          'false - - false ',
          'D92: after the paid period a cancelled plan no longer counts');

update public.support_purchases set status = 'grace_period', paid_until = now() + interval '3 days'
 where store_purchase_id = 'tok-1' and store = 'google';
select is(pg_temp.status_of('11111111-1111-1111-1111-111111111111'),
          'true google monthly-1 false ',
          'D92: a failed payment in its grace period still counts');
update public.support_purchases set status = 'on_hold'
 where store_purchase_id = 'tok-1' and store = 'google';
select is(pg_temp.status_of('11111111-1111-1111-1111-111111111111'),
          'false - - false ',
          'D92: a failed payment on hold no longer counts');
update public.support_purchases set status = 'refunded', paid_until = now() + interval '20 days'
 where store_purchase_id = 'tok-1' and store = 'google';
select is(pg_temp.status_of('11111111-1111-1111-1111-111111111111'),
          'false - - false ',
          'D92: a refund ends support at once, even before paid-until');

-- ---------------------------------------------------------------------------------------------
-- Test purchases never count unless this project says so (a production project never does).
insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id) values
  ('33333333-3333-3333-3333-333333333333', 'apple', true, 'monthly', 'supporter.monthly.3',
   'supporter.monthly.3', 'active', now() + interval '30 days', 'sandbox-1');
insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
select user_id, id, 'stars', now(), paid_until from public.support_purchases
 where store_purchase_id = 'sandbox-1';

select is(public.support_counts_test_purchases(), false,
          'D92: test purchases don''t count by default');
select is(pg_temp.status_of('33333333-3333-3333-3333-333333333333'),
          'false - - false ',
          'D92: a test purchase in production gives no badge and no lamp');
update admin.support_settings set count_test_purchases = true;
select is(pg_temp.status_of('33333333-3333-3333-3333-333333333333'),
          'true apple supporter.monthly.3 false stars',
          'D92: on a project that counts tests (dev), a sandbox purchase counts');
update admin.support_settings set count_test_purchases = false;

-- ---------------------------------------------------------------------------------------------
-- Google plan change: the new token points to the old row; only the newest counts.
insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id) values
  ('44444444-4444-4444-4444-444444444444', 'google', false, 'monthly', 'supporter', 'monthly-3',
   'active', now() + interval '25 days', 'tok-d1');
insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id, replaces_id)
select user_id, 'google', false, 'monthly', 'supporter', 'monthly-10', 'active',
       now() + interval '20 days', 'tok-d2', id
  from public.support_purchases where store_purchase_id = 'tok-d1';

select is((select status from public.support_purchases where store_purchase_id = 'tok-d1'),
          'replaced', 'D92: the old Google plan becomes replaced, not refunded');
select is(pg_temp.status_of('44444444-4444-4444-4444-444444444444'),
          'true google monthly-10 false ',
          'D92: only the newest plan counts, though the old one is paid further ahead');
update public.support_purchases set status = 'active' where store_purchase_id = 'tok-d1';
select is((select status from public.support_purchases where store_purchase_id = 'tok-d1'),
          'replaced', 'D92: a late notice for the old plan can''t make it count again');
update public.support_purchases set status = 'refunded' where store_purchase_id = 'tok-d1';
select is((select status from public.support_purchases where store_purchase_id = 'tok-d1'),
          'refunded', 'D92: a refund of the old plan is still recorded');
select is(pg_temp.status_of('44444444-4444-4444-4444-444444444444'),
          'true google monthly-10 false ',
          'D92: refunding a replaced plan doesn''t end support through the new one');

select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id,
      status, paid_until, store_purchase_id, replaces_id)
    select '33333333-3333-3333-3333-333333333333', 'google', false, 'monthly', 'supporter',
      'monthly-1', 'active', now() + interval '30 days', 'tok-steal', id
      from public.support_purchases where store_purchase_id = 'tok-d2'$$,
  '23514', null, 'D92: a plan change can''t replace another user''s purchase');
select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id,
      status, paid_until, store_purchase_id, replaces_id)
    select user_id, 'apple', false, 'monthly', 'supporter.monthly.1', 'supporter.monthly.1',
      'active', now() + interval '30 days', 'apple-d', id
      from public.support_purchases where store_purchase_id = 'tok-d2'$$,
  '23514', null, 'D92: a plan change stays in one store');
select throws_ok(
  $$insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id,
      status, paid_until, store_purchase_id, replaces_id)
    select user_id, 'google', false, 'monthly', 'supporter', 'monthly-50', 'active',
      now() + interval '30 days', 'tok-d3', id
      from public.support_purchases where store_purchase_id = 'tok-d1'$$,
  '23505', null, 'D92: a plan is replaced once; the chain of plan changes is a line');

-- ---------------------------------------------------------------------------------------------
-- Support in both stores at once: both rows are kept; the one paid furthest ahead is shown.
insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id) values
  ('44444444-4444-4444-4444-444444444444', 'apple', false, 'monthly', 'supporter.monthly.5',
   'supporter.monthly.5', 'active', now() + interval '28 days', 'apple-d1');
select is(pg_temp.status_of('44444444-4444-4444-4444-444444444444'),
          'true apple supporter.monthly.5 false ',
          'D92: support counts whichever phone it was bought on; with both, the one paid furthest');
select is((select count(*)::int from public.support_purchases
            where user_id = '44444444-4444-4444-4444-444444444444' and status = 'active'),
          2, 'D92: both stores'' records are kept');

-- ---------------------------------------------------------------------------------------------
-- Lamps: one per paid period, never from a plan change or a second store.
-- B gets a real Google plan from 09:00 (period of 30 days) and three Apple-style upgrades that day.
insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id) values
  ('22222222-2222-2222-2222-222222222222', 'apple', false, 'monthly', 'supporter.monthly.1',
   'supporter.monthly.1', 'active', '2027-01-24T09:00:00Z', 'apple-b1'),
  ('22222222-2222-2222-2222-222222222222', 'google', false, 'monthly', 'supporter', 'monthly-1',
   'active', '2027-01-24T18:00:00Z', 'tok-b1');

select lives_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, 'pomegranate', '2026-12-24T09:00:00Z', '2027-01-24T09:00:00Z'
      from public.support_purchases where store_purchase_id = 'apple-b1'$$,
  'D92: the first paid month gives a lamp');
select throws_ok(
  format($$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, %L, %L, %L from public.support_purchases where store_purchase_id = 'apple-b1'$$,
    lamp, starts, ends),
  '23514', null, 'D92: upgrade ' || n || ' on the same day gives no extra lamp')
  from (values (1, 'apricot', '2026-12-24T10:00:00Z', '2027-01-24T10:00:00Z'),
               (2, 'apricot', '2026-12-24T13:00:00Z', '2027-01-24T13:00:00Z'),
               (3, 'apricot', '2026-12-24T17:00:00Z', '2027-01-24T17:00:00Z'))
       as u(n, lamp, starts, ends);
select throws_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, 'apricot', '2026-12-24T18:00:00Z', '2027-01-24T18:00:00Z'
      from public.support_purchases where store_purchase_id = 'tok-b1'$$,
  '23514', null, 'D92: paying in the other store at the same time gives no second lamp');
select throws_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, 'pomegranate', '2026-12-24T09:00:00Z', '2027-01-24T09:00:00Z'
      from public.support_purchases where store_purchase_id = 'apple-b1'$$,
  '23514', null, 'D92: the same paid month arriving twice gives nothing');
select lives_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, 'apricot', '2027-01-24T09:00:00Z', '2027-02-24T09:00:00Z'
      from public.support_purchases where store_purchase_id = 'apple-b1'$$,
  'D92: the next month, starting as the last lamp''s period ends, gives the next lamp');
select lives_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, 'waves', '2027-02-24T18:00:00Z', '2027-03-24T18:00:00Z'
      from public.support_purchases where store_purchase_id = 'tok-b1'$$,
  'D92: a later month from the other store gives a lamp once the last period has ended');
select throws_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, 'apricot', '2027-04-24T09:00:00Z', '2027-05-24T09:00:00Z'
      from public.support_purchases where store_purchase_id = 'apple-b1'$$,
  '23505', null, 'D92: each lamp style is collected once');
select lives_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, null, p.s, p.s + interval '1 month'
      from public.support_purchases,
           (values ('2027-05-24T09:00:00Z'::timestamptz), ('2027-06-24T09:00:00Z')) as p(s)
     where store_purchase_id = 'apple-b1'$$,
  'D92: when no lamp is left, the paid month is recorded with no lamp, as often as needed');
select throws_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, 'original', '2027-08-24T09:00:00Z', '2027-09-24T09:00:00Z'
      from public.support_purchases where store_purchase_id = 'apple-b1'$$,
  '23514', null, 'D92: the original lamp is never a supporter lamp');
select throws_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select user_id, id, 'olive', '2027-08-24T09:00:00Z', '2027-09-24T09:00:00Z'
      from public.support_purchases where store_purchase_id = 'tok-1' and store = 'apple'$$,
  '23514', null, 'D92: a one-time gift gives no lamp');
select throws_ok(
  $$insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    select '22222222-2222-2222-2222-222222222222', id, 'olive', '2027-08-24T09:00:00Z',
           '2027-09-24T09:00:00Z'
      from public.support_purchases where store_purchase_id = 'tok-d2'$$,
  '23514', null, 'D92: a lamp can''t come from another user''s purchase');
select throws_ok(
  $$update public.support_lamps set period_start = '2030-01-01T00:00:00Z',
           period_end = '2030-02-01T00:00:00Z'
     where lamp_id = 'pomegranate' and user_id = '22222222-2222-2222-2222-222222222222'$$,
  '23514', null, 'D92: a collected lamp''s period never changes');

update public.support_purchases set status = 'refunded'
 where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'monthly';
select is(pg_temp.status_of('22222222-2222-2222-2222-222222222222'),
          'false - - false pomegranate,apricot,waves',
          'D92: lamps stay after a refund or cancelling, oldest first, without the empty months');

select * from finish();
rollback;
