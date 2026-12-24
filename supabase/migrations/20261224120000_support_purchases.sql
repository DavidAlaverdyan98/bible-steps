-- Optional support (D92): purchases from Google Play and the App Store, and the lamps they gave.
-- Rules R26, R28, R29; decisions D24, D92. Store setup: docs/runbooks/support-setup.md.
--
-- Same security model as every other table (D24): only Edge Functions (service_role) write. A
-- client reads its own rows only, and never the store's purchase ID or order ID (column grants).
-- The app reads its support state through get_support_status(). Prices are never stored: only
-- product and plan IDs (D92). Every row cascades with the auth user (R28, D92: the app warns an
-- active monthly supporter first, because deleting the account doesn't cancel the store
-- subscription).

-- ---------------------------------------------------------------------------------------------
-- admin.support_settings: one row. Whether TEST purchases (Google license testers, Apple sandbox,
-- which includes App Review) count as support on this project. Off by default, so a production
-- project never counts them; David turns it on for the dev project in the SQL editor
-- (docs/runbooks/support-setup.md). The admin schema is never exposed to the API (D80).
create table admin.support_settings (
  id boolean primary key default true constraint support_settings_one_row check (id),
  count_test_purchases boolean not null default false
);

insert into admin.support_settings (id) values (true);

alter table admin.support_settings enable row level security;

-- For get_support_status() and the Edge Functions: one answer, one place.
create function public.support_counts_test_purchases()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.count_test_purchases from admin.support_settings s where s.id), false);
$$;

revoke all on function public.support_counts_test_purchases() from public, anon, authenticated;
grant execute on function public.support_counts_test_purchases() to service_role;

-- ---------------------------------------------------------------------------------------------
-- support_purchases: one row per store purchase.
--   Google: one row per purchase token. A plan change makes a new token whose linkedPurchaseToken
--   names the old one; the new row's replaces_id points to the old row, which becomes 'replaced'.
--   Apple: one row per original transaction ID; a plan change in the group updates the same row.
--   Gifts (once): one row per purchase (Google token, Apple transaction ID).
-- Statuses: active (renewing, or a paid gift), cancelled (renewal off, paid until paid_until),
-- grace_period (payment failed, still counts until paid_until), on_hold (payment failed, doesn't
-- count), expired, refunded (ends support at once), replaced (an old plan after a plan change:
-- not a refund), pending (payment not finished).
create table public.support_purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  store text not null constraint support_purchases_store_check check (store in ('google', 'apple')),
  is_test boolean not null,
  kind text not null constraint support_purchases_kind_check check (kind in ('monthly', 'once')),
  -- Google: 'supporter' or 'gift_10'…; Apple: 'supporter.monthly.1'… or 'gift_10'….
  product_id text not null
    constraint support_purchases_product_id_check check (product_id ~ '^[a-z0-9][a-z0-9._-]{0,99}$'),
  -- Monthly only. Google: the base plan ('monthly-1'…); Apple: the product ID.
  plan_id text
    constraint support_purchases_plan_id_check check (plan_id ~ '^[a-z0-9][a-z0-9._-]{0,99}$'),
  status text not null
    constraint support_purchases_status_check check (status in (
      'active', 'cancelled', 'grace_period', 'on_hold', 'expired', 'refunded', 'replaced',
      'pending')),
  paid_until timestamptz,
  -- Google purchaseToken, or Apple originalTransactionId (monthly) / transactionId (once).
  -- Never readable by clients, never logged.
  store_purchase_id text not null
    constraint support_purchases_store_purchase_id_check
      check (length(store_purchase_id) between 1 and 1000),
  -- Google orderId of the latest payment; Apple transactionId of the latest payment.
  order_id text constraint support_purchases_order_id_check check (length(order_id) <= 200),
  replaces_id bigint references public.support_purchases (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint support_purchases_store_purchase_key unique (store, store_purchase_id),
  -- One successor per plan: the chain of plan changes is a line, never a tree.
  constraint support_purchases_replaces_key unique (replaces_id),
  constraint support_purchases_not_self check (replaces_id is distinct from id),
  constraint support_purchases_plan_check check (
    (kind = 'monthly' and plan_id is not null) or (kind = 'once' and plan_id is null)),
  constraint support_purchases_once_status_check check (
    kind = 'monthly' or status in ('active', 'refunded', 'pending')),
  constraint support_purchases_once_paid_until_check check (kind = 'monthly' or paid_until is null),
  constraint support_purchases_monthly_paid_until_check check (
    kind = 'once' or status = 'pending' or paid_until is not null),
  constraint support_purchases_replaces_monthly_check check (replaces_id is null or kind = 'monthly')
);

create index support_purchases_user_idx on public.support_purchases (user_id, kind, paid_until);

-- Before a write: a plan change links two monthly rows of the same user and store; a row that
-- has been replaced can never count again, even if an older notice arrives late; updated_at.
create function public.support_purchases_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.replaces_id is not null and not exists (
    select 1 from public.support_purchases p
     where p.id = new.replaces_id
       and p.user_id = new.user_id
       and p.store = new.store
       and p.kind = 'monthly'
  ) then
    raise exception 'support_purchases: a plan change must replace a monthly purchase of the same user and store'
      using errcode = '23514', constraint = 'support_purchases_replaces_same_owner';
  end if;

  if tg_op = 'UPDATE' and new.status <> 'refunded' and exists (
    select 1 from public.support_purchases p where p.replaces_id = new.id
  ) then
    new.status := 'replaced';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.support_purchases_before_write() from public, anon, authenticated;

create trigger support_purchases_before_write
  before insert or update on public.support_purchases
  for each row execute function public.support_purchases_before_write();

-- After a plan change is saved: the old plan becomes 'replaced' (not refunded: the person stays a
-- supporter through the new plan). A refunded old plan stays refunded.
create function public.support_purchases_mark_replaced()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.support_purchases
     set status = 'replaced'
   where id = new.replaces_id
     and status not in ('replaced', 'refunded');
  return null;
end;
$$;

revoke all on function public.support_purchases_mark_replaced() from public, anon, authenticated;

create trigger support_purchases_mark_replaced
  after insert or update of replaces_id on public.support_purchases
  for each row when (new.replaces_id is not null)
  execute function public.support_purchases_mark_replaced();

-- ---------------------------------------------------------------------------------------------
-- support_lamps: the lamps a user collected, one per paid period (D92), with the period it came
-- from. lamp_id is null when every lamp style was already collected: the period is still used up,
-- and David can find these rows (docs/runbooks/support-setup.md). Lamps stay after cancelling or
-- a refund (D92); they go only with the account (R28).
-- The rule that stops plan changes and double support from giving extra lamps: a period gives a
-- lamp only if it starts on or after the end of the last period that gave this user a lamp, in
-- either store (enforced by the trigger below).
create table public.support_lamps (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  purchase_id bigint not null references public.support_purchases (id) on delete cascade,
  lamp_id text
    constraint support_lamps_lamp_id_check
      check (lamp_id ~ '^[a-z][a-z0-9_-]{0,39}$' and lamp_id <> 'original'),
  period_start timestamptz not null,
  period_end timestamptz not null,
  created_at timestamptz not null default now(),
  constraint support_lamps_period_check check (period_end > period_start),
  -- Each lamp style once per user. Several "none left" rows (null) are allowed.
  constraint support_lamps_user_lamp_key unique (user_id, lamp_id)
);

create index support_lamps_user_period_idx on public.support_lamps (user_id, period_end);

create function public.support_lamps_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_end timestamptz;
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id or new.purchase_id <> old.purchase_id
       or new.period_start <> old.period_start or new.period_end <> old.period_end then
      raise exception 'support_lamps: a collected lamp''s owner, purchase and period never change'
        using errcode = '23514', constraint = 'support_lamps_immutable';
    end if;
    return new;
  end if;

  if not exists (
    select 1 from public.support_purchases p
     where p.id = new.purchase_id and p.user_id = new.user_id and p.kind = 'monthly'
  ) then
    raise exception 'support_lamps: a lamp comes from a monthly purchase of the same user'
      using errcode = '23514', constraint = 'support_lamps_purchase_owner';
  end if;

  -- One writer per user at a time, so two notices can't both pass the check below.
  perform pg_advisory_xact_lock(hashtextextended('support_lamps:' || new.user_id::text, 0));

  select max(l.period_end) into last_end from public.support_lamps l where l.user_id = new.user_id;
  if last_end is not null and new.period_start < last_end then
    raise exception 'support_lamps: this period starts before the last lamp''s period ended'
      using errcode = '23514', constraint = 'support_lamps_period_after_last';
  end if;
  return new;
end;
$$;

revoke all on function public.support_lamps_before_write() from public, anon, authenticated;

create trigger support_lamps_before_write
  before insert or update on public.support_lamps
  for each row execute function public.support_lamps_before_write();

-- ---------------------------------------------------------------------------------------------
-- Row-level security and privileges (D24): own rows only, SELECT only; no purchase or order IDs.
alter table public.support_purchases enable row level security;
alter table public.support_lamps enable row level security;

create policy "Users read their own support purchases" on public.support_purchases
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Users read their own lamps" on public.support_lamps
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on table public.support_purchases, public.support_lamps from anon, authenticated;

grant select (id, user_id, store, is_test, kind, product_id, plan_id, status, paid_until,
              replaces_id, created_at, updated_at)
  on table public.support_purchases to authenticated;
grant select on table public.support_lamps to authenticated;

grant select, insert, update, delete on table public.support_purchases, public.support_lamps
  to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke all on all sequences in schema public from anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- get_support_status(): what the app needs, for the caller only (D92). Always one row.
-- A purchase counts while it is a monthly plan that is active, cancelled or in its grace period,
-- not yet past paid_until, not replaced by a newer plan, and real (or test purchases count on
-- this project). It counts whichever phone it was bought on. If both stores count, the one paid
-- furthest ahead is shown. Collected lamps are listed oldest first; they never depend on status.
create function public.get_support_status()
returns table (
  is_supporter boolean,
  store text,
  plan_id text,
  is_cancelled boolean,
  paid_until timestamptz,
  lamps text[]
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select auth.uid() as uid, public.support_counts_test_purchases() as tests_count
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
    collected.lamps
  from collected
  left join current_plan c on true;
$$;

revoke all on function public.get_support_status() from public, anon, authenticated;
grant execute on function public.get_support_status() to authenticated;
