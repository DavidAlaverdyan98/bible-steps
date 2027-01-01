-- D108. Edge Functions connect as the database owner. No client policies.
create table admin.heroes_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users on delete set null,
  store text not null check (store in ('apple', 'google')),
  is_test boolean not null,
  environment text generated always as
    (case when not is_test then 'production'
          when store = 'apple' then 'sandbox' else 'license_test' end) stored,
  purchase_id text not null check (length(purchase_id) between 1 and 1000),
  plan text check (plan in ('monthly', 'quarterly', 'yearly')),
  status text not null check (status in
    ('pending','active','cancelled','grace_period','on_hold','expired','refunded','replaced')),
  renews boolean not null,
  paid_until timestamptz,
  grace_until timestamptz,
  checked_at timestamptz not null,
  next_check_at timestamptz,
  replaced_by bigint unique,
  last_order_id text check (length(last_order_id) between 1 and 200),
  next_plan text check (next_plan in ('monthly', 'quarterly', 'yearly') and next_plan <> plan),
  unique (store, is_test, purchase_id),
  unique (store, is_test, id),
  foreign key (store, is_test, replaced_by)
    references admin.heroes_subscriptions (store, is_test, id),
  check (plan is not null or status = 'replaced'),
  check ((status = 'replaced') = (replaced_by is not null)),
  check (replaced_by is null or (store = 'google' and replaced_by <> id)),
  check (status not in ('active','cancelled') or paid_until is not null),
  check (status <> 'grace_period' or grace_until is not null)
);
create index heroes_owner on admin.heroes_subscriptions (user_id) where user_id is not null;
create index heroes_due on admin.heroes_subscriptions (next_check_at) where next_check_at is not null;

-- Verified access windows for delayed results. Closing one keeps prior progress.
create table admin.heroes_subscription_periods (
  subscription_id bigint references admin.heroes_subscriptions on delete cascade,
  order_id text not null check (length(order_id) between 1 and 200),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  stopped_at timestamptz,
  primary key (subscription_id, starts_at)
);

-- Short-lived delivery receipts only. Never store a notification body.
create table admin.billing_events (
  subscription_id bigint references admin.heroes_subscriptions on delete cascade,
  event_id text not null check (length(event_id) between 1 and 128),
  received_at timestamptz not null default now(),
  primary key (subscription_id, event_id)
);
create index billing_events_age on admin.billing_events (received_at);

alter table admin.heroes_subscriptions enable row level security;
alter table admin.heroes_subscription_periods enable row level security;
alter table admin.billing_events enable row level security;
revoke all on admin.heroes_subscriptions, admin.heroes_subscription_periods,
  admin.billing_events from public, anon, authenticated, service_role;
