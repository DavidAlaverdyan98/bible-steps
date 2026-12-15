-- Step 4, Task 4.3: server-only rate-limit and directional cooldown events for `friends`
-- (R28, R34, R36, D24, D76).
-- Stores no usernames, invite codes, or search text; rows are pruned on write and cascade on delete.

create table public.social_rate_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null
    constraint social_rate_events_kind_check
      check (kind in ('request', 'search', 'decline', 'cancel')),
  target_id uuid references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint social_rate_events_cooldown_needs_target_check check (
    kind not in ('decline', 'cancel') or (target_id is not null and target_id <> user_id)
  )
);

-- Covers user_id FK cascade, hourly per-user rate checks, and per-user pruning.
create index social_rate_events_user_kind_created_idx
  on public.social_rate_events (user_id, kind, created_at desc);

-- Covers directional per-pair cooldown lookups (7d decline, 24h cancel).
create index social_rate_events_pair_cooldown_idx
  on public.social_rate_events (user_id, target_id, kind, created_at desc)
  where kind in ('decline', 'cancel');

-- Covers target_id FK cascade.
create index social_rate_events_target_id_idx
  on public.social_rate_events (target_id)
  where target_id is not null;

-- Server-only table: RLS enabled, no client policies, zero privileges for anon/authenticated (D24).
alter table public.social_rate_events enable row level security;

revoke all on table public.social_rate_events from anon, authenticated;
revoke all on sequence public.social_rate_events_id_seq from anon, authenticated;

grant select, insert, update, delete on table public.social_rate_events to service_role;
grant usage, select on sequence public.social_rate_events_id_seq to service_role;
