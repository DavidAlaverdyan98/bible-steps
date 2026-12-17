-- Step 4, Task 4.7: moderation for one person (R36, R37, D19, D74, D80, docs/privacy.md).
-- Everything here is for David in the Supabase dashboard's SQL editor, which runs as postgres.
-- The admin schema is not in config.jsonc's api.schemas, so the Data API never exposes it, and
-- every privilege is revoked from public, anon, authenticated and service_role as well.
-- Guide: docs/runbooks/moderation.md.

-- ---------------------------------------------------------------------------------------------
-- The rename notice (D80): set by admin.rename_username, read by the user's own app (RLS: own row
-- only, as every profile column), cleared by update-profile when the user saves a username.
alter table public.profiles
  add column username_reset_at timestamptz,
  add constraint profiles_username_reset_needs_username_check check (
    username_reset_at is null or username is not null
  );

-- ---------------------------------------------------------------------------------------------
create schema admin;

revoke all on schema admin from public, anon, authenticated, service_role;
alter default privileges in schema admin revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema admin revoke all on functions from public, anon, authenticated, service_role;
alter default privileges in schema admin revoke all on sequences from public, anon, authenticated, service_role;

-- The username word lists (R37, D19), normalised as checkUsername reads them. Filled only by the
-- generated *_username_words.sql migrations (npm run db:username-words, D80).
create table admin.username_words (
  kind text not null
    constraint username_words_kind_check check (kind in ('offensive', 'reserved')),
  word text not null
    constraint username_words_word_check check (word <> '' and word = lower(word)),
  primary key (kind, word)
);

alter table admin.username_words enable row level security;

-- ---------------------------------------------------------------------------------------------
-- admin.username_problem(name): the same answer as checkUsername in src/domain/username.ts
-- (length, characters, dots, offensive, reserved), or null when the name is allowed. A Deno test
-- (supabase/functions/_shared/username_parity.test.ts) holds the two to the same answers.

-- JS String.length: UTF-16 code units, so a character outside the BMP counts twice.
create function admin.js_length(s text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce(sum(case when ascii(c) > 65535 then 2 else 1 end), 0)::integer
    from regexp_split_to_table(s, '') as c
   where c <> '';
$$;

-- deLeet: 0→o, 1→i or l, 3→e, 4→a, 5→s, 7→t.
create function admin.de_leet(s text, one_as text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(s, '013457', 'o' || one_as || 'east');
$$;

create function admin.strip_edge_digits(s text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(s, '^[0-9]+|[0-9]+$', '', 'g');
$$;

-- Repeated characters squeezed to one ("aaabb" → "ab").
create function admin.squeeze(s text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(s, '(.)\1+', '\1', 'g');
$$;

create function admin.username_problem(name text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  lower_name text;
  compact text;
  leet_i text;
  leet_l text;
  squeezed text;
  exact text[];
  token text;
begin
  if name is null then
    return 'length';
  end if;
  if admin.js_length(name) < 3 or admin.js_length(name) > 20 then
    return 'length';
  end if;
  if name !~ '^[A-Za-z0-9_.]+$' then
    return 'characters';
  end if;
  if left(name, 1) = '.' or right(name, 1) = '.' or position('..' in name) > 0 then
    return 'dots';
  end if;

  -- normalize(): only ASCII is left, so lower() is the same as toLowerCase().
  lower_name := lower(name);
  compact := replace(replace(lower_name, '.', ''), '_', '');
  leet_i := admin.de_leet(compact, 'i');
  leet_l := admin.de_leet(compact, 'l');
  squeezed := admin.squeeze(compact);
  exact := array[
    compact,
    admin.strip_edge_digits(compact),
    leet_i,
    leet_l,
    admin.strip_edge_digits(leet_i),
    admin.strip_edge_digits(leet_l)
  ];
  for token in
    select t from regexp_split_to_table(lower_name, '[._]+') as t where t <> ''
  loop
    exact := exact || array[
      token,
      admin.strip_edge_digits(token),
      admin.de_leet(token, 'i'),
      admin.de_leet(token, 'l')
    ];
  end loop;
  exact := array_remove(exact, '');

  -- Offensive before reserved, as in checkUsername.
  if exists (
    select 1
      from admin.username_words w
     where w.kind = 'offensive'
       and (
         w.word = any (exact)
         or (
           length(w.word) >= 4
           and (
             position(w.word in compact) > 0
             or position(w.word in leet_i) > 0
             or position(w.word in leet_l) > 0
             or (
               length(admin.squeeze(w.word)) >= 4
               and position(admin.squeeze(w.word) in squeezed) > 0
             )
           )
         )
       )
  ) then
    return 'offensive';
  end if;

  if exists (
    select 1 from admin.username_words w where w.kind = 'reserved' and w.word = any (exact)
  ) then
    return 'reserved';
  end if;

  return null;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- admin.rename_username(user_id, new_name) (R37): the checks of update-profile (format, word
-- lists, unique ignoring case), then the rename and the notice (D80). Changes nothing on error.
create function admin.rename_username(target_user_id uuid, new_name text)
returns table (old_username text, new_username text)
language plpgsql
set search_path = ''
as $$
declare
  problem text;
  previous text;
begin
  problem := admin.username_problem(new_name);
  if problem in ('offensive', 'reserved') then
    raise exception 'username_not_allowed (%): choose another name', problem
      using errcode = '22023';
  elsif problem is not null then
    raise exception 'username_%: the name breaks the format rules (D19)', problem
      using errcode = '22023';
  end if;

  select p.username::text into previous
    from public.profiles p
   where p.user_id = target_user_id
     for update;
  if not found then
    raise exception 'no_profile: no user with id %', target_user_id using errcode = 'P0002';
  end if;

  begin
    update public.profiles
       set username = new_name,
           username_reset_at = now()
     where user_id = target_user_id;
  exception when unique_violation then
    raise exception 'username_taken: % is taken (case is ignored)', new_name
      using errcode = '23505';
  end;

  return query select previous, new_name;
end;
$$;

-- admin.mark_report_handled(report_id): closes one open report; returns when.
create function admin.mark_report_handled(report_id uuid)
returns timestamptz
language plpgsql
set search_path = ''
as $$
declare
  row_kind text;
  handled timestamptz;
begin
  select r.kind, r.handled_at into row_kind, handled
    from public.blocks_reports r
   where r.id = report_id
     for update;
  if not found then
    raise exception 'report_not_found: no report with id %', report_id using errcode = 'P0002';
  elsif row_kind <> 'report' then
    raise exception 'not_a_report: % is a block, not a report', report_id using errcode = '22023';
  elsif handled is not null then
    raise exception 'already_handled: report % was handled at %', report_id, handled
      using errcode = '22023';
  end if;

  update public.blocks_reports set handled_at = now() where id = report_id
  returning handled_at into handled;
  return handled;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Views for the dashboard. The reporter is never shown: acting on a report doesn't need it.

-- Open reports, oldest first (privacy.md: within 7 days at most).
create view admin.open_reports
with (security_invoker = true)
as
select r.id as report_id,
       r.created_at,
       floor(extract(epoch from (now() - r.created_at)) / 86400)::integer as days_open,
       r.target_id,
       p.username::text as reported_username,
       r.reason,
       r.note,
       (select count(*)
          from public.blocks_reports x
         where x.target_id = r.target_id and x.kind = 'report')::integer as reports_on_this_user,
       p.username_reset_at as renamed_at
  from public.blocks_reports r
  left join public.profiles p on p.user_id = r.target_id
 where r.kind = 'report'
   and r.handled_at is null
 order by r.created_at;

-- Users reported more than once (open or handled), most open reports first.
create view admin.repeat_reported
with (security_invoker = true)
as
select r.target_id,
       p.username::text as username,
       count(*)::integer as report_count,
       (count(*) filter (where r.handled_at is null))::integer as open_count,
       count(distinct r.reporter_id)::integer as distinct_reporters,
       min(r.created_at) as first_reported_at,
       max(r.created_at) as last_reported_at
  from public.blocks_reports r
  left join public.profiles p on p.user_id = r.target_id
 where r.kind = 'report'
 group by r.target_id, p.username
having count(*) > 1
 order by open_count desc, report_count desc, last_reported_at desc;

-- ---------------------------------------------------------------------------------------------
-- Functions get EXECUTE for PUBLIC when created; take it (and everything else) away.
revoke all on all tables in schema admin from public, anon, authenticated, service_role;
revoke all on all functions in schema admin from public, anon, authenticated, service_role;
