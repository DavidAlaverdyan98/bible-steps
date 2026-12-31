-- Local stack only (supabase db reset runs it; never a migration, never on a cloud project).
-- D81, D105: the local stack confirms emails like the cloud projects do, so the dev-only Test A/B/C
-- accounts (@local.test) are confirmed as soon as they are made.
create or replace function public.local_confirm_test_accounts()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.email like '%@local.test' and new.email_confirmed_at is null then
    new.email_confirmed_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.local_confirm_test_accounts() from public, anon, authenticated;

drop trigger if exists local_confirm_test_accounts on auth.users;
create trigger local_confirm_test_accounts
  before insert or update on auth.users
  for each row execute function public.local_confirm_test_accounts();
