-- The lesson-pack bucket (R22, D24, D65): public to read, and no client may write to it.
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

select is((select public from storage.buckets where id = 'content'), true,
          'D65: the content bucket exists and is public');
select is((select allowed_mime_types from storage.buckets where id = 'content'),
          array['application/json'], 'D65: it holds JSON only');

-- No client role may add, change or remove a file in it.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('content', 'packs/x.json')$$,
  '42501', null, 'D24: anon can''t upload a pack');
reset role;

insert into auth.users (id, aud, role, email)
values ('11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'a@test.local');
set local role authenticated;
set local request.jwt.claims =
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('content', 'packs/x.json')$$,
  '42501', null, 'D24: a signed-in user can''t upload a pack');
select is_empty(
  $$select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
      and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')$$,
  'D24: storage.objects has no write policy for clients');
reset role;

select * from finish();
rollback;
