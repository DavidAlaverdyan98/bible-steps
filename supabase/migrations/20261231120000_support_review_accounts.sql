-- D92 amendment (Dec 31, 2026, David): review accounts.
-- Apple's and Google's reviewers sign in with a test account David gives them. For accounts on
-- this small private list, a TEST purchase (Apple sandbox, Google license tester) counts like a
-- real one, also on production: the next lamp, the badge, the plan. For everyone else nothing
-- changes: test purchases count only where admin.support_settings.count_test_purchases is on
-- (never on production).
--
-- Rules:
-- * The list lives in the private admin schema (D80): no API role can use the schema, read the
--   table or call the function, so the app can't read the list or see that it exists. Only David
--   changes it, in the SQL editor (docs/runbooks/support-setup.md). No Edge Function writes to it.
-- * It only widens which TEST purchases count. Whether a purchase is a test is what Google or
--   Apple said when the server checked it with them (support_purchases.is_test); a purchase the
--   store didn't confirm is never saved, for anyone.
-- * Each entry has an end date (active_until) and stops counting after it, at most a year after it
--   was added. After that, the account's test lamps and plan no longer show.
-- * Purchases stay marked is_test = true for ever, so nothing that counts support money or real
--   supporters includes them (no price is ever stored, D92).
-- * Deleting the account removes the entry (on delete cascade, R28).
-- * label names the entry ('apple-review'): never an email or a name (R26).

create table admin.support_review_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  label text not null constraint support_review_accounts_label check (
    char_length(label) between 1 and 40 and label !~ '@'
  ),
  added_at timestamptz not null default now(),
  active_until timestamptz not null,
  constraint support_review_accounts_end check (
    active_until > added_at and active_until <= added_at + interval '1 year'
  )
);

alter table admin.support_review_accounts enable row level security;
revoke all on table admin.support_review_accounts from public, anon, authenticated, service_role;

-- One answer per user: the project setting, or this user is on the list and the entry hasn't
-- ended. Its callers already run as the database owner (get_support_status() and
-- is_active_supporter() are security definer; the Edge Functions connect as the owner), so it runs
-- with the caller's rights like every admin function (D80); no API role may call it.
create function admin.support_counts_test_purchases_for(p_user uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.support_counts_test_purchases()
      or exists (
        select 1
          from admin.support_review_accounts r
         where r.user_id = p_user
           and r.active_until > now()
      );
$$;

revoke all on function admin.support_counts_test_purchases_for(uuid)
  from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- is_active_supporter(): as in 20261224130000_support_badge.sql, with the per-user answer.
create or replace function public.is_active_supporter(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.support_purchases p
     where p.user_id = p_user
       and p.kind = 'monthly'
       and p.status in ('active', 'cancelled', 'grace_period')
       and p.paid_until > now()
       and (not p.is_test or admin.support_counts_test_purchases_for(p_user))
       and not exists (select 1 from public.support_purchases n where n.replaces_id = p.id)
  );
$$;

revoke all on function public.is_active_supporter(uuid) from public, anon, authenticated;
grant execute on function public.is_active_supporter(uuid) to service_role;

-- ---------------------------------------------------------------------------------------------
-- get_support_status(): as in 20261224130000_support_badge.sql, with the caller's own answer.
create or replace function public.get_support_status()
returns table (
  is_supporter boolean,
  store text,
  plan_id text,
  is_cancelled boolean,
  paid_until timestamptz,
  lamps text[],
  badge_visible boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select auth.uid() as uid, admin.support_counts_test_purchases_for(auth.uid()) as tests_count
  ),
  current_plan as (
    select p.store, p.plan_id, p.status, p.paid_until
      from public.support_purchases p, me
     where me.uid is not null
       and p.user_id = me.uid
       and p.kind = 'monthly'
       and p.status in ('active', 'cancelled', 'grace_period')
       and p.paid_until > now()
       and (not p.is_test or me.tests_count)
       and not exists (select 1 from public.support_purchases n where n.replaces_id = p.id)
     order by p.paid_until desc, p.id desc
     limit 1
  ),
  collected as (
    select coalesce(array_agg(l.lamp_id order by l.period_start, l.id), '{}') as lamps
      from public.support_lamps l
      join public.support_purchases p on p.id = l.purchase_id
      cross join me
     where me.uid is not null
       and l.user_id = me.uid
       and l.lamp_id is not null
       and (not p.is_test or me.tests_count)
  )
  select
    c.store is not null,
    c.store,
    c.plan_id,
    coalesce(c.status = 'cancelled', false),
    c.paid_until,
    collected.lamps,
    coalesce((select pr.show_supporter_badge from public.profiles pr, me
               where pr.user_id = me.uid), false)
  from collected
  left join current_plan c on true;
$$;

revoke all on function public.get_support_status() from public, anon, authenticated;
grant execute on function public.get_support_status() to authenticated;
