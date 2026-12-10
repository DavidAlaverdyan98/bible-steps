-- review_items (R16–R20, D15, D24, D64): a user reads only their own items, no client writes,
-- levels stay 1 to 5, and deleting the account deletes the items (R28).
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, aud, role, email)
values ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local'),
       ('22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'b@test.local');

insert into public.review_items
  (user_id, exercise_id, course_id, lesson_id, level, due_date, last_reviewed_at, rev)
select id, 'sb-1-01-e1', 'simple-bible', 'sb-1-01', 1, '2026-12-11', now(), 1 from auth.users
 where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');

select has_column('public', 'lessons_catalog', 'exercise_ids',
                  'D17: the catalog lists each lesson''s exercise IDs');
select is(
  (select column_default::text from information_schema.columns
    where table_schema = 'public' and table_name = 'lessons_catalog'
      and column_name = 'exercise_ids'),
  '''{}''::text[]',
  'D17: rows published before the column have an empty list');

-- Constraints.
select throws_ok(
  $$insert into public.review_items
      (user_id, exercise_id, course_id, lesson_id, level, due_date, last_reviewed_at, rev)
    values ('11111111-1111-1111-1111-111111111111', 'x', 'c', 'l', 6, '2026-12-11', now(), 2)$$,
  '23514', null, 'R17: a level above 5 is refused');
select throws_ok(
  $$insert into public.review_items
      (user_id, exercise_id, course_id, lesson_id, level, due_date, last_reviewed_at, rev)
    values ('11111111-1111-1111-1111-111111111111', 'x', 'c', 'l', 0, '2026-12-11', now(), 2)$$,
  '23514', null, 'R17: a level below 1 is refused');
select throws_ok(
  $$insert into public.review_items
      (user_id, exercise_id, course_id, lesson_id, level, due_date, last_reviewed_at, rev)
    values ('11111111-1111-1111-1111-111111111111', 'sb-1-01-e1', 'c', 'l', 1, '2026-12-11', now(), 2)$$,
  '23505', null, 'D15: one item per user and exercise');

-- Anonymous: nothing.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.review_items', '42501', null, 'D24: anon can''t read review items');
select throws_ok('delete from public.review_items', '42501', null, 'D24: anon can''t delete review items');

-- User A: their own item only, and no writes.
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select results_eq(
  'select user_id::text from public.review_items',
  $$values ('11111111-1111-1111-1111-111111111111')$$,
  'D24: a user reads only their own review items');
select throws_ok(
  $$insert into public.review_items
      (user_id, exercise_id, course_id, lesson_id, level, due_date, last_reviewed_at, rev)
    values ('11111111-1111-1111-1111-111111111111', 'y', 'c', 'l', 1, '2026-12-11', now(), 2)$$,
  '42501', null, 'D24: a signed-in user can''t insert review items');
select throws_ok('update public.review_items set level = 5', '42501', null,
                 'D24: a signed-in user can''t update review items');
select throws_ok('delete from public.review_items', '42501', null,
                 'D24: a signed-in user can''t delete review items');
select throws_ok('truncate public.review_items', '42501', null,
                 'D24: a signed-in user can''t truncate review items');
select throws_ok('update public.lessons_catalog set exercise_ids = ''{}''', '42501', null,
                 'D24: a signed-in user can''t change the exercise lists');

-- The server's role writes; deleting the account deletes the items.
reset role;
set local role service_role;
select lives_ok(
  $$update public.review_items set level = 2
     where user_id = '11111111-1111-1111-1111-111111111111'$$,
  'R29: service_role (sync) can write review items');
reset role;
select is((select level::int from public.review_items
            where user_id = '11111111-1111-1111-1111-111111111111'), 2,
          'R29: the change by service_role is saved');
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.review_items
            where user_id = '11111111-1111-1111-1111-111111111111'), 0,
          'R28: deleting the account deletes its review items');

select * from finish();
rollback;
