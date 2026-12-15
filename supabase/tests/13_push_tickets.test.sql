-- Step 4, Task 4.6: push tickets are server-only and leave with the account (R28, R40, D24, D79).
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

insert into auth.users (id, aud, role, email) values
  ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local');

select has_table('public', 'push_tickets', 'R40: push_tickets exists');

select is(
  (select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'push_tickets'),
  true,
  'D24: push_tickets has row-level security on');

select is(
  (select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'push_tickets'),
  0,
  'D24: push_tickets has no client policy at all');

insert into public.push_tickets (ticket_id, user_id, token) values
  ('ticket-1', '11111111-1111-1111-1111-111111111111', 'ExponentPushToken[a]');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok(
  'select * from public.push_tickets',
  '42501', null, 'D24: authenticated cannot read push_tickets, not even its own');
reset role;

select throws_ok(
  $$insert into public.push_tickets (ticket_id, user_id, token)
    values ('', '11111111-1111-1111-1111-111111111111', 'x')$$,
  '23514', null, 'R40: an empty ticket ID is refused');

delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is(
  (select count(*)::int from public.push_tickets),
  0,
  'R28: deleting the account deletes its push tickets');

select * from finish();
rollback;
