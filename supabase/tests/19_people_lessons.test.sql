-- D96, D24: People of the Bible (people_lessons). Only Edge Functions (service role) read or
-- write it; no client can read, insert, update, delete or truncate. Its checks keep bad rows out.
begin;
create extension if not exists pgtap with schema extensions;

select plan(15);

-- Start empty (catalog:publish may have filled it); rolled back at the end.
delete from public.people_lessons;
insert into public.people_lessons (person_id, position, lesson_id) values
  ('david', 1, 'sb-25-01'), ('david', 2, 'sb-25-02');

select is(
  (select relrowsecurity from pg_class where oid = 'public.people_lessons'::regclass),
  true,
  'D24: people_lessons has row-level security on'
);
select is(
  (select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'people_lessons'),
  0,
  'D96: people_lessons has no policy: no client reads or writes it'
);
select is(
  has_table_privilege('service_role', 'public.people_lessons', 'SELECT')
    and has_table_privilege('service_role', 'public.people_lessons', 'INSERT')
    and has_table_privilege('service_role', 'public.people_lessons', 'UPDATE')
    and has_table_privilege('service_role', 'public.people_lessons', 'DELETE'),
  true,
  'R29: Edge Functions (service role) can read and write people_lessons'
);

-- Checks.
select throws_ok($$insert into public.people_lessons values ('david', 1, 'sb-25-03')$$, '23505',
                 null, 'D96: one lesson per place in a person''s list');
select throws_ok($$insert into public.people_lessons values ('david', 0, 'sb-25-03')$$, '23514',
                 null, 'D96: places start at 1');
select throws_ok($$insert into public.people_lessons values ('David!', 3, 'sb-25-03')$$, '23514',
                 null, 'D96: person IDs are lower-case words joined by dashes');
select throws_ok($$insert into public.people_lessons values ('david', 3, 'Genesis 1')$$, '23514',
                 null, 'D96: lesson IDs look like sb-25-01');

-- Anonymous.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok('select * from public.people_lessons', '42501', null,
                 'D96: anon can''t read people_lessons');
select throws_ok($$insert into public.people_lessons values ('x', 1, 'sb-1-01')$$, '42501', null,
                 'D24: anon can''t insert into people_lessons');

-- Signed in.
reset role;
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok('select * from public.people_lessons', '42501', null,
                 'D96: a signed-in user can''t read people_lessons');
select throws_ok($$insert into public.people_lessons values ('x', 1, 'sb-1-01')$$, '42501', null,
                 'D24: a signed-in user can''t insert into people_lessons');
select throws_ok('update public.people_lessons set position = position', '42501', null,
                 'D24: a signed-in user can''t update people_lessons');
select throws_ok('delete from public.people_lessons', '42501', null,
                 'D24: a signed-in user can''t delete from people_lessons');
select throws_ok('truncate public.people_lessons', '42501', null,
                 'D24: a signed-in user can''t truncate people_lessons');

reset role;
select is((select count(*)::int from public.people_lessons), 2,
          'D96: the rows are still there after the refused writes');

select * from finish();
rollback;
