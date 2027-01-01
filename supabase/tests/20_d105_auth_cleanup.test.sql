-- D105, R26: Supabase Auth keeps no name or picture (users, identities, audit log), at the first
-- sign-in and at every later one. An unconfirmed email never opens an account: confirming clears
-- the password the address had. The triggers never block a sign-in.
begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

-- A Google or Facebook sign-in, as Supabase Auth writes it.
insert into auth.users (id, aud, role, email, email_confirmed_at, raw_user_meta_data)
values ('d1050000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
        'ani@test.local', now(),
        '{"sub":"g-1","name":"Ani P","full_name":"Ani P","avatar_url":"https://x/p.png",
          "picture":"https://x/p.png","email":"ani@test.local","email_verified":true,
          "lang":"hy","custom_claims":{"hd":"x"}}');

select is(
  (select raw_user_meta_data from auth.users where id = 'd1050000-0000-4000-8000-000000000001'),
  '{"sub":"g-1","email":"ani@test.local","email_verified":true,"lang":"hy"}'::jsonb,
  'R26, D105: a new user keeps no name, picture or other provider claims; the language stays'
);

-- The second sign-in writes the name again.
update auth.users
   set raw_user_meta_data = raw_user_meta_data || '{"name":"Ani P","nickname":"ani"}'
 where id = 'd1050000-0000-4000-8000-000000000001';

select is(
  (select raw_user_meta_data ? 'name' or raw_user_meta_data ? 'nickname' from auth.users
    where id = 'd1050000-0000-4000-8000-000000000001'),
  false,
  'R26, D105: the name written again at the next sign-in is removed too'
);

update auth.users set raw_user_meta_data = '{"lang":"xx"}'
 where id = 'd1050000-0000-4000-8000-000000000001';
select is(
  (select raw_user_meta_data from auth.users where id = 'd1050000-0000-4000-8000-000000000001'),
  '{}'::jsonb,
  'D105: only an app language (hy, en, ru) is kept, never other text'
);

insert into auth.identities (provider_id, user_id, identity_data, provider)
values ('g-1', 'd1050000-0000-4000-8000-000000000001',
        '{"sub":"g-1","iss":"https://accounts.google.com","email":"ani@test.local",
          "email_verified":true,"name":"Ani P","picture":"https://x/p.png","given_name":"Ani"}',
        'google');

select is(
  (select identity_data from auth.identities where provider_id = 'g-1'),
  '{"sub":"g-1","iss":"https://accounts.google.com","email":"ani@test.local","email_verified":true}'::jsonb,
  'R26, D105: the identity keeps no name or picture'
);
select is(
  (select email from auth.identities where provider_id = 'g-1'),
  'ani@test.local',
  'D105: the identity keeps its email, which links the same confirmed email to one account'
);

update auth.identities
   set identity_data = identity_data || '{"name":"Ani P","picture":"https://x/p2.png"}'
 where provider_id = 'g-1';
select is(
  (select identity_data ?| array['name', 'picture'] from auth.identities where provider_id = 'g-1'),
  false,
  'R26, D105: an identity updated at the next sign-in is cleaned too'
);

insert into auth.audit_log_entries (id, payload)
values ('d1050000-0000-4000-8000-0000000000a1',
        '{"action":"login","actor_id":"x","actor_name":"Ani P","actor_username":"ani@test.local"}');
select is(
  (select payload::jsonb ? 'actor_name' from auth.audit_log_entries
    where id = 'd1050000-0000-4000-8000-0000000000a1'),
  false,
  'R26, D105: the audit log keeps no name'
);
select is(
  (select payload::jsonb ->> 'action' from auth.audit_log_entries
    where id = 'd1050000-0000-4000-8000-0000000000a1'),
  'login',
  'D105: the rest of the audit entry stays'
);

-- Odd data passes through untouched: cleaning never blocks a sign-in.
insert into auth.users (id, aud, role, email, raw_user_meta_data)
values ('d1050000-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
        'odd@test.local', '[1,2]');
select is(
  (select raw_user_meta_data from auth.users where id = 'd1050000-0000-4000-8000-000000000002'),
  '[1,2]'::jsonb,
  'D105: data that is not an object is left as it is, and the insert works'
);
select lives_ok(
  $$insert into auth.users (id, aud, role, email, raw_user_meta_data)
    values ('d1050000-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
            'null@test.local', null)$$,
  'D105: no metadata at all is fine'
);

-- The unconfirmed-email attack: someone signs up with another person's address.
insert into auth.users (id, aud, role, email, encrypted_password, confirmation_token,
                        confirmation_sent_at)
values ('d1050000-0000-4000-8000-000000000004', 'authenticated', 'authenticated',
        'victim@test.local', extensions.crypt('attacker-pass', extensions.gen_salt('bf')),
        'hashed-code', now());

-- The owner enters the code: Supabase confirms the address and clears the token.
update auth.users set email_confirmed_at = now(), confirmation_token = ''
 where id = 'd1050000-0000-4000-8000-000000000004';
select is(
  (select encrypted_password from auth.users where id = 'd1050000-0000-4000-8000-000000000004'),
  null,
  'D105: confirming an address clears the password it had (the owner sets theirs after the code)'
);

update auth.users set encrypted_password = extensions.crypt('owner-pass', extensions.gen_salt('bf'))
 where id = 'd1050000-0000-4000-8000-000000000004';
select isnt(
  (select encrypted_password from auth.users where id = 'd1050000-0000-4000-8000-000000000004'),
  null,
  'D105: the password saved after the code stays'
);

update auth.users set email_confirmed_at = now() + interval '1 second'
 where id = 'd1050000-0000-4000-8000-000000000004';
select isnt(
  (select encrypted_password from auth.users where id = 'd1050000-0000-4000-8000-000000000004'),
  null,
  'D105: an address that was already confirmed keeps its password'
);

insert into auth.users (id, aud, role, email, email_confirmed_at, encrypted_password)
values ('d1050000-0000-4000-8000-000000000005', 'authenticated', 'authenticated',
        'admin-made@test.local', now(), extensions.crypt('pass-1234', extensions.gen_salt('bf')));
select isnt(
  (select encrypted_password from auth.users where id = 'd1050000-0000-4000-8000-000000000005'),
  null,
  'D105: a user made already confirmed keeps its password'
);

-- An admin call (dashboard, test helpers, App Review accounts): inserted, then confirmed, with no
-- sign-up code ever sent.
insert into auth.users (id, aud, role, email, encrypted_password, confirmation_token)
values ('d1050000-0000-4000-8000-000000000006', 'authenticated', 'authenticated',
        'admin-two-step@test.local', extensions.crypt('pass-1234', extensions.gen_salt('bf')), '');
update auth.users set email_confirmed_at = now()
 where id = 'd1050000-0000-4000-8000-000000000006';
select isnt(
  (select encrypted_password from auth.users where id = 'd1050000-0000-4000-8000-000000000006'),
  null,
  'D105: a user an admin makes and confirms keeps its password (no sign-up code was sent)'
);

select ok(
  not has_function_privilege('authenticated', 'public.d105_clean_user_metadata()', 'execute')
  and not has_function_privilege('anon', 'public.d105_clear_password_on_confirm()', 'execute'),
  'D24: the trigger functions are not callable through the Data API'
);

select is(
  (select count(*)::int from pg_trigger
    where tgname in ('d105_clean_user_metadata', 'd105_clear_password_on_confirm',
                     'd105_clean_identity_data', 'd105_clean_audit_payload')
      and not tgisinternal),
  4,
  'D105: all four triggers are in place'
);

select * from finish();
rollback;
