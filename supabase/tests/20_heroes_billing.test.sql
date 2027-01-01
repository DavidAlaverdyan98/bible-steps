begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

select ok(bool_and(relrowsecurity) and count(*) = 3, 'D24: all billing tables have RLS')
from pg_class where relnamespace = 'admin'::regnamespace
and relname in ('heroes_subscriptions','heroes_subscription_periods','billing_events');
select is(count(*), 0::bigint, 'D24: no policies')
from pg_policies where schemaname = 'admin'
and tablename in ('heroes_subscriptions','heroes_subscription_periods','billing_events');
select ok(not bool_or(has_table_privilege(r, 'admin.' || t, 'select,insert,update,delete')),
  'R26: no billing table grants for API roles')
from unnest(array['anon','authenticated','service_role']) r,
unnest(array['heroes_subscriptions','heroes_subscription_periods','billing_events']) t;

insert into auth.users (id) values ('13000000-0000-4000-8000-000000000001');
insert into admin.heroes_subscriptions
  (store,is_test,purchase_id,plan,status,renews,checked_at)
values ('apple',true,'test-h3','monthly','pending',false,now()),
       ('apple',false,'test-h3','monthly','pending',false,now());
select is(count(distinct environment),2::bigint,'D108: test and production are separate')
from admin.heroes_subscriptions where purchase_id='test-h3';
select ok(bool_and(user_id is null),'D108: unclaimed by default')
from admin.heroes_subscriptions where purchase_id='test-h3';
select throws_ok($$update admin.heroes_subscriptions set is_test=true where purchase_id='test-h3'$$,
  '23505',null,'D108: one purchase per environment');
select throws_ok($$update admin.heroes_subscriptions set plan='monthly-3' where purchase_id='test-h3'$$,
  '23514',null,'D108: no Support plans');
select throws_ok($$update admin.heroes_subscriptions set status='active' where purchase_id='test-h3'$$,
  '23514',null,'D108: no active plan without expiry');
select throws_ok($$update admin.heroes_subscriptions set next_plan='monthly' where purchase_id='test-h3'$$,
  '23514',null,'D108: scheduled plan must differ');
select throws_ok($$update admin.heroes_subscriptions set status='replaced',replaced_by=id where purchase_id='test-h3'$$,
  '23514',null,'D108: no self-replacement');
select throws_ok($$insert into admin.heroes_subscription_periods
  select id,'order',now(),now(),null from admin.heroes_subscriptions where purchase_id='test-h3'$$,
  '23514',null,'D108: no empty period');
insert into admin.billing_events(subscription_id,event_id)
select id,'event' from admin.heroes_subscriptions where purchase_id='test-h3';
select throws_ok($$insert into admin.billing_events(subscription_id,event_id)
  select id,'event' from admin.heroes_subscriptions where purchase_id='test-h3'$$,
  '23505',null,'D108: duplicate events rejected');
update admin.heroes_subscriptions set user_id='13000000-0000-4000-8000-000000000001'
where purchase_id='test-h3';
delete from auth.users where id='13000000-0000-4000-8000-000000000001';
select ok(bool_and(user_id is null),'R28: deletion unlinks the account')
from admin.heroes_subscriptions where purchase_id='test-h3';
delete from admin.heroes_subscriptions where purchase_id='test-h3';
select is(count(*),0::bigint,'R26: no orphan receipts') from admin.billing_events where event_id='event';
select * from finish();
rollback;
