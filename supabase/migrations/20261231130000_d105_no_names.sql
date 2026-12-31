-- D105, R26: an account stores no name and no picture (and, below, an unconfirmed email never
-- opens an account). Facebook (and Google) send the person's
-- name and picture at every sign-in, and Supabase Auth writes them into auth.users
-- (raw_user_meta_data), auth.identities (identity_data) and auth.audit_log_entries (actor_name).
-- These triggers keep only the keys below and run before every insert and update, so a second
-- sign-in that writes the name again is cleaned too. Any error leaves the row as Supabase wrote
-- it: cleaning must never block a sign-in. Supabase's own Auth server logs (outside the
-- database) still see the name for their retention period; the privacy policy says so.

-- The keys Supabase Auth needs. identity_data's email is what links the same confirmed email to
-- one account, so it stays. `lang` is the app language for the code emails (D105). The filter is
-- written inside each trigger: Supabase Auth's database role may call no other function.

create or replace function public.d105_clean_user_metadata()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  begin
    if new.raw_user_meta_data is not null and jsonb_typeof(new.raw_user_meta_data) = 'object' then
      new.raw_user_meta_data := coalesce(
        (select jsonb_object_agg(key, value) from jsonb_each(new.raw_user_meta_data)
          where key in ('sub', 'email', 'email_verified', 'phone_verified', 'provider_id', 'iss',
                        'lang')),
        '{}'::jsonb
      );
      -- Only an app language, never other text someone typed.
      if not coalesce(new.raw_user_meta_data ->> 'lang' in ('hy', 'en', 'ru'), false) then
        new.raw_user_meta_data := new.raw_user_meta_data - 'lang';
      end if;
    end if;
  exception when others then
    raise warning 'd105_clean_user_metadata skipped (%)', sqlstate;
  end;
  return new;
end;
$$;

create or replace function public.d105_clean_identity_data()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  begin
    if new.identity_data is not null and jsonb_typeof(new.identity_data) = 'object' then
      new.identity_data := coalesce(
        (select jsonb_object_agg(key, value) from jsonb_each(new.identity_data)
          where key in ('sub', 'email', 'email_verified', 'phone_verified', 'provider_id', 'iss')),
        '{}'::jsonb
      );
    end if;
  exception when others then
    raise warning 'd105_clean_identity_data skipped (%)', sqlstate;
  end;
  return new;
end;
$$;

create or replace function public.d105_clean_audit_payload()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  begin
    if new.payload is not null and jsonb_typeof(new.payload::jsonb) = 'object' then
      new.payload := (new.payload::jsonb - 'actor_name')::json;
    end if;
  exception when others then
    raise warning 'd105_clean_audit_payload skipped (%)', sqlstate;
  end;
  return new;
end;
$$;

-- D105: an unconfirmed email never opens an account. Supabase Auth keeps the password of whoever
-- signed up first, and doesn't replace it when the real owner signs up again and confirms with the
-- code. So when an address that was waiting for a sign-up code (a confirmation token) gets
-- confirmed, the password it had is cleared; the app saves the password the person just typed
-- right after the code (src/features/account/emailFlow.ts). An unconfirmed user can't sign in, so
-- nobody can have used the old password before. Users made in the dashboard or by an admin call
-- (no code was ever sent) keep their password.
create or replace function public.d105_clear_password_on_confirm()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  begin
    if old.email_confirmed_at is null and new.email_confirmed_at is not null
       and old.confirmation_token is not null and old.confirmation_token <> ''
       and new.encrypted_password is not null and new.encrypted_password <> '' then
      new.encrypted_password := null;
    end if;
  exception when others then
    raise warning 'd105_clear_password_on_confirm skipped (%)', sqlstate;
  end;
  return new;
end;
$$;

-- Not callable through the Data API.
revoke all on function public.d105_clean_user_metadata() from public, anon, authenticated;
revoke all on function public.d105_clean_identity_data() from public, anon, authenticated;
revoke all on function public.d105_clean_audit_payload() from public, anon, authenticated;
revoke all on function public.d105_clear_password_on_confirm() from public, anon, authenticated;

create trigger d105_clean_user_metadata
  before insert or update of raw_user_meta_data on auth.users
  for each row execute function public.d105_clean_user_metadata();

create trigger d105_clear_password_on_confirm
  before update of email_confirmed_at on auth.users
  for each row execute function public.d105_clear_password_on_confirm();

create trigger d105_clean_identity_data
  before insert or update of identity_data on auth.identities
  for each row execute function public.d105_clean_identity_data();

create trigger d105_clean_audit_payload
  before insert on auth.audit_log_entries
  for each row execute function public.d105_clean_audit_payload();

-- Accounts made before this migration (Google sign-ins since Step 2): cleaned once now. If the
-- project refuses these updates, the migration still applies and each account is cleaned at its
-- next sign-in.
do $$
begin
  update auth.users set raw_user_meta_data = raw_user_meta_data
   where raw_user_meta_data is not null;
  update auth.identities set identity_data = identity_data
   where identity_data is not null;
  update auth.audit_log_entries set payload = (payload::jsonb - 'actor_name')::json
   where payload is not null and payload::jsonb ? 'actor_name';
exception when others then
  raise warning 'D105: existing auth rows not cleaned (%); they are cleaned at the next sign-in',
    sqlstate;
end;
$$;
