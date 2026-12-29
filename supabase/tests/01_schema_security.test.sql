-- D24: every table has RLS on, and no client role may write anywhere.
-- These checks read the catalog of every table in `public`, so a table added later is covered too.
begin;
create extension if not exists pgtap with schema extensions;

select plan(13);

select is(
  (select count(*)::int from pg_tables where schemaname = 'public'),
  19,
  'D24: public has the 7 Step 2 tables, review_items, the 7 Step 4 social tables, push_tickets, the 2 support tables (D92) and people_lessons (D96)'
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
select has_trigger('auth', 'users', 'on_auth_user_deleted_blocks',
                   'R28: a trigger deletes a user''s blocks before auth.users deletion');

select is(
  (select p.prosecdef from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'handle_deleted_user_blocks'),
  true,
  'D24: handle_deleted_user_blocks() is SECURITY DEFINER');

select is(
  (select 'search_path=""' = any(coalesce(p.proconfig, '{}'::text[])) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname = 'handle_deleted_user_blocks'),
  true,
  'D24: handle_deleted_user_blocks() fixes search_path to empty string');

select is(
  has_function_privilege('public', 'public.handle_deleted_user_blocks()', 'EXECUTE'),
  false,
  'D24: public cannot execute handle_deleted_user_blocks()');

select is(
  has_function_privilege('anon', 'public.handle_deleted_user_blocks()', 'EXECUTE'),
  false,
  'D24: anon cannot execute handle_deleted_user_blocks()');

select is(
  has_function_privilege('authenticated', 'public.handle_deleted_user_blocks()', 'EXECUTE'),
  false,
  'D24: authenticated cannot execute handle_deleted_user_blocks()');

select * from finish();
rollback;
