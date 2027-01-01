begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select ok(relrowsecurity, 'D24: the Heroes rate-limit table has RLS')
from pg_class where oid = 'admin.heroes_rate_limits'::regclass;
select is(count(*), 0::bigint, 'D24: no policies')
from pg_policies where schemaname = 'admin' and tablename = 'heroes_rate_limits';
select ok(not bool_or(has_table_privilege(r, 'admin.heroes_rate_limits', 'select,insert,update,delete')),
  'R26: no grants for API roles')
from unnest(array['anon','authenticated','service_role']) r;
select throws_ok($$insert into admin.heroes_rate_limits (kind, key_hash, window_start)
  values ('ip', '203.0.113.7', now())$$, '23514', null, 'R26: only hashes, never a raw address');
select throws_ok($$insert into admin.heroes_rate_limits (kind, key_hash, window_start)
  values ('email', repeat('a', 64), now())$$, '23514', null, 'D108: only IP and proof counters');
insert into admin.heroes_rate_limits (kind, key_hash, window_start) values ('proof', repeat('b', 64), now());
select throws_ok($$insert into admin.heroes_rate_limits (kind, key_hash, window_start)
  select kind, key_hash, window_start from admin.heroes_rate_limits where key_hash = repeat('b', 64)$$,
  '23505', null, 'D108: one counter per key and hour');
select * from finish();
rollback;
