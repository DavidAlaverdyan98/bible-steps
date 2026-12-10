-- D24: every table has RLS on, and no client role may write anywhere.
-- These checks read the catalog of every table in `public`, so a table added later is covered too.
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

select is(
  (select count(*)::int from pg_tables where schemaname = 'public'),
  8,
  'D24: public has the 7 Step 2 tables and review_items (update this count when a step adds tables)'
);

select is(
  (select coalesce(array_agg(tablename::text order by tablename), '{}')
     from pg_tables where schemaname = 'public' and not rowsecurity),
  '{}'::text[],
  'D24: every table in public has row-level security on'
);

select is(
  (select coalesce(array_agg(distinct (tablename || ' ' || cmd) order by (tablename || ' ' || cmd)), '{}')
     from pg_policies where schemaname = 'public' and cmd <> 'SELECT'),
  '{}'::text[],
  'D24: no table has an insert, update, delete or ALL policy'
);

select is(
  (select coalesce(array_agg(distinct (table_name || ' ' || grantee || ' ' || privilege_type)), '{}')
     from information_schema.role_table_grants
     where table_schema = 'public'
       and grantee in ('anon', 'authenticated')
       and privilege_type <> 'SELECT'),
  '{}'::text[],
  'D24: anon and authenticated hold no privilege but SELECT on any table'
);

select is(
  (select coalesce(array_agg(relname::text order by relname), '{}')
     from pg_class
    where relnamespace = 'public'::regnamespace
      and relkind = 'r'
      -- One privilege per call: with a list, has_table_privilege is true if any one is held.
      and not (has_table_privilege('service_role', oid, 'SELECT')
               and has_table_privilege('service_role', oid, 'INSERT')
               and has_table_privilege('service_role', oid, 'UPDATE')
               and has_table_privilege('service_role', oid, 'DELETE'))),
  '{}'::text[],
  'R29: service_role (Edge Functions) can read and write every table'
);

select is(
  (select coalesce(array_agg(distinct table_name::text), '{}')
     from information_schema.role_table_grants
     where table_schema = 'public' and grantee = 'anon'),
  '{}'::text[],
  'R26: anon holds no privilege on any table'
);

select has_trigger('auth', 'users', 'on_auth_user_created', 'D1: a trigger creates the profile');

select * from finish();
rollback;
