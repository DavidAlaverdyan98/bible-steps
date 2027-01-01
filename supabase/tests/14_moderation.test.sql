-- Step 4, Task 4.7: moderation views and admin functions (R36, R37, D19, D24, D74, D80).
-- The admin schema is for the SQL editor (postgres) only: no API role can reach anything in it.
begin;
create extension if not exists pgtap with schema extensions;

select plan(46);

-- ---------------------------------------------------------------------------------------------
-- Nothing in admin is reachable by public, anon, authenticated or service_role (11 assertions).

select is(
  (select count(*)::int from pg_class
    where relnamespace = 'admin'::regnamespace and relkind in ('r', 'v')),
  9,
  'D80: two report views, word table, two Support tables (D92), three Heroes billing tables and the Heroes rate limits (D108)');
select is(
  (select count(*)::int from pg_proc where pronamespace = 'admin'::regnamespace),
  8,
  'D80: admin holds eight functions (the eighth: support_counts_test_purchases_for, D92)');

select is(
  (select array_agg(r order by r) from unnest(array['public', 'anon', 'authenticated', 'service_role']) r
    where has_schema_privilege(r, 'admin', 'USAGE')),
  null,
  'D80: no API role has USAGE on the admin schema');
select is(
  (select array_agg(r order by r) from unnest(array['public', 'anon', 'authenticated', 'service_role']) r
    where has_schema_privilege(r, 'admin', 'CREATE')),
  null,
  'D80: no API role can create objects in the admin schema');

select is(
  (select count(*)::int
     from pg_class c
    cross join unnest(array['anon', 'authenticated', 'service_role']) r
    cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p
    where c.relnamespace = 'admin'::regnamespace and c.relkind in ('r', 'v')
      and has_table_privilege(r, c.oid, p)),
  0,
  'D80: anon, authenticated and service_role hold no privilege on any admin table or view');
select is(
  (select count(*)::int
     from pg_class c, aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
    where c.relnamespace = 'admin'::regnamespace and c.relkind in ('r', 'v')
      and a.grantee = 0),
  0,
  'D80: public holds no privilege on any admin table or view');
select is(
  (select count(*)::int
     from pg_proc f
    cross join unnest(array['anon', 'authenticated', 'service_role']) r
    where f.pronamespace = 'admin'::regnamespace
      and has_function_privilege(r, f.oid, 'EXECUTE')),
  0,
  'D80: anon, authenticated and service_role can execute no admin function');
select is(
  (select count(*)::int
     from pg_proc f, aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
    where f.pronamespace = 'admin'::regnamespace and a.grantee = 0),
  0,
  'D80: public can execute no admin function');
select is(
  (select count(*)::int from pg_proc
    where pronamespace = 'admin'::regnamespace and prosecdef),
  0,
  'D80: no admin function is SECURITY DEFINER (they run with the caller''s rights)');
select is(
  (select count(*)::int from pg_proc
    where pronamespace = 'admin'::regnamespace
      and not ('search_path=""' = any(coalesce(proconfig, '{}'::text[])))),
  0,
  'D80: every admin function fixes search_path to the empty string');
select is(
  (select count(*)::int from pg_class
    where relnamespace = 'admin'::regnamespace and relkind = 'v'
      and not ('security_invoker=true' = any(coalesce(reloptions, '{}'::text[])))),
  0,
  'D80: both views run with the caller''s rights (security_invoker)');

-- ---------------------------------------------------------------------------------------------
-- Fixtures: reporters R1, R2; target T (Bad_Name); U (Taken_Name).
insert into auth.users (id, aud, role, email) values
  ('a1111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'r1@test.local'),
  ('a2222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'r2@test.local'),
  ('a3333333-3333-3333-3333-333333333333', 'authenticated', 'authenticated', 't@test.local'),
  ('a4444444-4444-4444-4444-444444444444', 'authenticated', 'authenticated', 'u@test.local');
update public.profiles set username = 'Bad_Name', avatar_id = 'star'
 where user_id = 'a3333333-3333-3333-3333-333333333333';
update public.profiles set username = 'Taken_Name', avatar_id = 'leaf'
 where user_id = 'a4444444-4444-4444-4444-444444444444';

insert into public.blocks_reports (id, reporter_id, target_id, kind, reason, note, created_at, handled_at) values
  ('b0000000-0000-0000-0000-000000000001', 'a1111111-1111-1111-1111-111111111111',
   'a3333333-3333-3333-3333-333333333333', 'report', 'offensive_username', 'rude name',
   now() - interval '3 days', null),
  ('b0000000-0000-0000-0000-000000000002', 'a2222222-2222-2222-2222-222222222222',
   'a3333333-3333-3333-3333-333333333333', 'report', 'spam', null,
   now() - interval '1 day', null),
  ('b0000000-0000-0000-0000-000000000003', 'a1111111-1111-1111-1111-111111111111',
   'a4444444-4444-4444-4444-444444444444', 'report', 'other', null,
   now() - interval '5 days', now() - interval '4 days'),
  ('b0000000-0000-0000-0000-000000000004', 'a1111111-1111-1111-1111-111111111111',
   'a4444444-4444-4444-4444-444444444444', 'block', null, null,
   now() - interval '2 days', null);

-- ---------------------------------------------------------------------------------------------
-- anon and authenticated are refused everything (10 assertions).
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from admin.open_reports', '42501', null,
  'D80: anon cannot read admin.open_reports');
select throws_ok('select * from admin.repeat_reported', '42501', null,
  'D80: anon cannot read admin.repeat_reported');
select throws_ok('select * from admin.username_words', '42501', null,
  'D80: anon cannot read admin.username_words');
select throws_ok(
  $$select * from admin.rename_username('a3333333-3333-3333-3333-333333333333', 'Anon_Name')$$,
  '42501', null, 'D80: anon cannot call admin.rename_username');
select throws_ok(
  $$select admin.mark_report_handled('b0000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'D80: anon cannot call admin.mark_report_handled');
reset role;

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"a1111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok('select * from admin.open_reports', '42501', null,
  'D80: a signed-in user cannot read admin.open_reports');
select throws_ok('select * from admin.repeat_reported', '42501', null,
  'D80: a signed-in user cannot read admin.repeat_reported');
select throws_ok('select admin.username_problem(''abc'')', '42501', null,
  'D80: a signed-in user cannot call admin.username_problem');
select throws_ok(
  $$select * from admin.rename_username('a3333333-3333-3333-3333-333333333333', 'Self_Name')$$,
  '42501', null, 'D80: a signed-in user cannot call admin.rename_username');
select throws_ok(
  $$select admin.mark_report_handled('b0000000-0000-0000-0000-000000000001')$$,
  '42501', null, 'D80: a signed-in user cannot call admin.mark_report_handled');
reset role;

-- ---------------------------------------------------------------------------------------------
-- The views (4 assertions).
select results_eq(
  $$select report_id, reported_username, reason, note, reports_on_this_user, days_open
      from admin.open_reports$$,
  $$values
    ('b0000000-0000-0000-0000-000000000001'::uuid, 'Bad_Name', 'offensive_username', 'rude name', 2, 3),
    ('b0000000-0000-0000-0000-000000000002'::uuid, 'Bad_Name', 'spam', null::text, 2, 1)$$,
  'R37: open_reports lists open reports oldest first, never blocks or handled reports');
select is(
  (select count(*)::int from information_schema.columns
    where table_schema = 'admin' and table_name = 'open_reports'
      and column_name like 'reporter%'),
  0,
  'D80: open_reports never shows who reported');
select results_eq(
  $$select target_id, username, report_count, open_count, distinct_reporters
      from admin.repeat_reported$$,
  $$values ('a3333333-3333-3333-3333-333333333333'::uuid, 'Bad_Name', 2, 2, 2)$$,
  'R37: repeat_reported lists only users reported more than once');
select is(
  (select renamed_at from admin.open_reports limit 1),
  null,
  'D80: open_reports shows no rename before one happens');

-- ---------------------------------------------------------------------------------------------
-- rename_username refuses what update-profile refuses, and changes nothing (9 assertions).
select throws_like(
  $$select * from admin.rename_username('a3333333-3333-3333-3333-333333333333', 'ab')$$,
  'username_length:%', 'D19: rename refuses a name that is too short');
select throws_like(
  $$select * from admin.rename_username('a3333333-3333-3333-3333-333333333333', 'kind name')$$,
  'username_characters:%', 'D19: rename refuses characters outside a–z A–Z 0–9 _ .');
select throws_like(
  $$select * from admin.rename_username('a3333333-3333-3333-3333-333333333333', 'kind..name')$$,
  'username_dots:%', 'D74: rename refuses consecutive dots');
select throws_like(
  $$select * from admin.rename_username('a3333333-3333-3333-3333-333333333333', 'Supp0rt_1')$$,
  'username_not_allowed (reserved)%', 'D19: rename refuses a reserved name, however dressed up');
select throws_like(
  $$select * from admin.rename_username('a3333333-3333-3333-3333-333333333333', 'xb1tchy')$$,
  'username_not_allowed (offensive)%', 'R37: rename refuses an offensive name, however dressed up');
select throws_ok(
  $$select * from admin.rename_username('a3333333-3333-3333-3333-333333333333', 'taken_NAME')$$,
  '23505', null, 'R37: rename refuses a name taken in any letter case');
select throws_ok(
  $$select * from admin.rename_username('a9999999-9999-9999-9999-999999999999', 'Kind_Name')$$,
  'P0002', null, 'D80: rename refuses an unknown user');
select results_eq(
  $$select username::text, username_reset_at from public.profiles
     where user_id = 'a3333333-3333-3333-3333-333333333333'$$,
  $$values ('Bad_Name', null::timestamptz)$$,
  'D80: a refused rename changes nothing');
select is(admin.username_problem('Kind_Name'), null,
  'D80: username_problem allows a name the app allows');

-- A rename that passes, and its notice (5 assertions).
select results_eq(
  $$select * from admin.rename_username('a3333333-3333-3333-3333-333333333333', 'Kind_Name')$$,
  $$values ('Bad_Name', 'Kind_Name')$$,
  'R37: rename returns the old and the new name');
select results_eq(
  $$select username::text, username_reset_at is not null from public.profiles
     where user_id = 'a3333333-3333-3333-3333-333333333333'$$,
  $$values ('Kind_Name', true)$$,
  'D80: rename saves the name and turns the notice on');
select is(
  (select count(*)::int from admin.open_reports
    where reported_username = 'Kind_Name' and renamed_at is not null),
  2,
  'D80: open_reports shows the new name and when it was renamed');
select throws_ok(
  $$update public.profiles set username = null
     where user_id = 'a3333333-3333-3333-3333-333333333333'$$,
  '23514', null, 'D80: a profile with the notice on keeps a username');
select is(
  (select username_reset_at from public.profiles
    where user_id = 'a4444444-4444-4444-4444-444444444444'),
  null,
  'D80: rename touches only the user it names');

-- ---------------------------------------------------------------------------------------------
-- mark_report_handled (7 assertions).
select isnt(
  admin.mark_report_handled('b0000000-0000-0000-0000-000000000001'),
  null,
  'R37: mark_report_handled closes an open report and returns when');
select results_eq(
  'select report_id from admin.open_reports',
  $$values ('b0000000-0000-0000-0000-000000000002'::uuid)$$,
  'R37: a handled report leaves open_reports');
select results_eq(
  'select open_count from admin.repeat_reported',
  $$values (1)$$,
  'R37: repeat_reported counts only the open one as open');
select throws_like(
  $$select admin.mark_report_handled('b0000000-0000-0000-0000-000000000001')$$,
  'already_handled:%', 'D80: a report is handled only once');
select throws_like(
  $$select admin.mark_report_handled('b0000000-0000-0000-0000-000000000004')$$,
  'not_a_report:%', 'D80: a block is not a report and stays as it is');
select throws_like(
  $$select admin.mark_report_handled('b0000000-0000-0000-0000-000000000099')$$,
  'report_not_found:%', 'D80: an unknown report id is refused');
select is(
  (select handled_at from public.blocks_reports where id = 'b0000000-0000-0000-0000-000000000004'),
  null,
  'D80: the block row is unchanged');

select * from finish();
rollback;
