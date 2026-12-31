-- D92 amendment: review accounts. The list is private (no API role can read it, call its function
-- or use the admin schema); a listed account's test purchase counts until the entry's end date;
-- nobody else's does; deleting the account removes the entry.
begin;
create extension if not exists pgtap with schema extensions;

select plan(19);

-- A: review account. B: ordinary tester. C: review account whose entry has ended.
insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 'c@test.local');

-- The production setting: test purchases don't count.
update admin.support_settings set count_test_purchases = false;

-- A test (sandbox) monthly plan with a lamp for each of them.
insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
  paid_until, store_purchase_id)
select u.id, 'apple', true, 'monthly', 'supporter.monthly.3', 'supporter.monthly.3', 'active',
       now() + interval '20 days', 'sandbox-' || left(u.id::text, 1)
  from auth.users u
 where u.id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
                '33333333-3333-3333-3333-333333333333');
insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
select user_id, id, 'pomegranate', now() - interval '10 days', paid_until
  from public.support_purchases;

insert into admin.support_review_accounts (user_id, label, added_at, active_until) values
  ('11111111-1111-1111-1111-111111111111', 'apple-review', now(), now() + interval '30 days'),
  ('33333333-3333-3333-3333-333333333333', 'google-review', now() - interval '40 days',
   now() - interval '1 day');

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
  select btrim(concat_ws(' ', s.is_supporter::text, array_to_string(s.lamps, ',')))
    into answer
    from public.get_support_status() s;
  execute 'reset role';
  return answer;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Private: the app can't read the list, call its function or even use the schema.
select is(has_schema_privilege('authenticated', 'admin', 'USAGE'), false,
  'D92: signed-in users can''t use the admin schema');
select is(has_schema_privilege('anon', 'admin', 'USAGE'), false,
  'D92: signed-out callers can''t use the admin schema');
select is(has_schema_privilege('service_role', 'admin', 'USAGE'), false,
  'D92: the API''s secret-key role can''t use the admin schema either');
select is(
  (select count(*)::int from unnest(array['anon', 'authenticated', 'service_role']) r
    where has_table_privilege(r, 'admin.support_review_accounts', 'SELECT')
       or has_table_privilege(r, 'admin.support_review_accounts', 'INSERT')
       or has_table_privilege(r, 'admin.support_review_accounts', 'UPDATE')
       or has_table_privilege(r, 'admin.support_review_accounts', 'DELETE')),
  0, 'D92: no API role may read or change the review list');
select is(
  (select count(*)::int from unnest(array['anon', 'authenticated', 'service_role']) r
    where has_function_privilege(r, 'admin.support_counts_test_purchases_for(uuid)', 'EXECUTE')),
  0, 'D92: no API role may call the review-list function');
select is(
  (select relrowsecurity from pg_class where oid = 'admin.support_review_accounts'::regclass),
  true, 'D92: the review list has row-level security on');

-- ---------------------------------------------------------------------------------------------
-- Who counts.
select is(pg_temp.status_of('11111111-1111-1111-1111-111111111111'), 'true pomegranate',
  'D92: a review account''s test purchase gives the plan and the lamp, also on production');
select is(public.is_active_supporter('11111111-1111-1111-1111-111111111111'), true,
  'D92: a review account counts as a supporter for the badge');
select is(pg_temp.status_of('22222222-2222-2222-2222-222222222222'), 'false',
  'D92: anyone not on the list: a test purchase still gives nothing on production');
select is(public.is_active_supporter('22222222-2222-2222-2222-222222222222'), false,
  'D92: anyone not on the list is no supporter from a test purchase');

-- The end date.
select is(pg_temp.status_of('33333333-3333-3333-3333-333333333333'), 'false',
  'D92: after its end date a review entry stops counting');
select is(public.is_active_supporter('33333333-3333-3333-3333-333333333333'), false,
  'D92: after its end date a review account is no supporter');
update admin.support_review_accounts set active_until = now() + interval '1 minute'
 where user_id = '33333333-3333-3333-3333-333333333333';
select is(pg_temp.status_of('33333333-3333-3333-3333-333333333333'), 'true pomegranate',
  'D92: only a new end date (set by David) makes an ended entry count again');

select throws_ok(
  $$insert into admin.support_review_accounts (user_id, label, active_until)
    values ('22222222-2222-2222-2222-222222222222', 'apple-review', now() + interval '2 years')$$,
  '23514', null, 'D92: an entry lasts at most a year');
select throws_ok(
  $$insert into admin.support_review_accounts (user_id, label, active_until)
    values ('22222222-2222-2222-2222-222222222222', 'apple-review', null)$$,
  '23502', null, 'D92: every entry has an end date');
select throws_ok(
  $$insert into admin.support_review_accounts (user_id, label, active_until)
    values ('22222222-2222-2222-2222-222222222222', 'reviewer@example.com', now() + interval '1 day')$$,
  '23514', null, 'R26: the label is never an email');

-- The project setting still works as before for everyone.
update admin.support_settings set count_test_purchases = true;
select is(pg_temp.status_of('22222222-2222-2222-2222-222222222222'), 'true pomegranate',
  'D92: where the project counts test purchases (dev), everyone''s count, as before');
update admin.support_settings set count_test_purchases = false;

-- ---------------------------------------------------------------------------------------------
-- Deleting the account removes the entry (R28).
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is(
  (select count(*)::int from admin.support_review_accounts
    where user_id = '11111111-1111-1111-1111-111111111111'),
  0, 'R28: deleting the account removes it from the review list');
select is((select count(*)::int from admin.support_review_accounts), 1,
  'R28: other entries stay');

select * from finish();
rollback;
