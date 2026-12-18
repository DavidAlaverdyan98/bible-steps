-- D84: execute the exact command stored by pg_cron inside this rolled-back transaction.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is(
  (select count(*)::int from cron.job where jobname = 'expire-push-tickets' and active
    and database = current_database() and schedule = '0 * * * *'),
  1, 'D84: one active hourly job for this database');

insert into auth.users (id, aud, role)
values ('88888888-1111-4444-8888-111111111111', 'authenticated', 'authenticated');
insert into public.push_tickets (ticket_id, user_id, token, created_at)
select 'd84-' || hours, '88888888-1111-4444-8888-111111111111', 'ExponentPushToken[test]',
  now() - make_interval(hours => hours)
from unnest(array[1, 21, 22, 23, 24, 25]) as t(hours);

select lives_ok((select command from cron.job where jobname = 'expire-push-tickets'),
  'D84: cleanup runs without delivery or network access');
select results_eq(
  $$select ticket_id from public.push_tickets where ticket_id like 'd84-%' order by ticket_id$$,
  $$values ('d84-1'::text), ('d84-21'::text)$$,
  'D84: discard at 22 hours, retain newer tickets');
select lives_ok((select command from cron.job where jobname = 'expire-push-tickets'),
  'D84: repeating the sweep is safe');
select ok(not has_table_privilege('anon', 'public.push_tickets', 'delete'),
  'D24: anon cannot delete tickets');
select ok(not has_table_privilege('authenticated', 'public.push_tickets', 'delete'),
  'D24: authenticated cannot delete tickets');

select * from finish();
rollback;
