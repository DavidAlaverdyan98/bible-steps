-- D108, H5: how often one IP address or one store proof asked verify-heroes, claim-heroes,
-- heroes-access or heroes-pack. Only HMAC-SHA256 hashes with a server-only secret salt
-- (HEROES_RATE_LIMIT_SALT), never the address or the proof. Rows older than 24 hours are deleted
-- on every write (supabase/functions/_shared/billing/rate_limit.ts). Edge Functions connect as
-- the database owner. No client policies.
create table admin.heroes_rate_limits (
  kind text not null check (kind in ('ip', 'proof')),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  hits integer not null default 1 check (hits > 0),
  primary key (kind, key_hash, window_start)
);
create index heroes_rate_limits_age on admin.heroes_rate_limits (window_start);

alter table admin.heroes_rate_limits enable row level security;
revoke all on admin.heroes_rate_limits from public, anon, authenticated, service_role;
