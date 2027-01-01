import { createHmac } from 'node:crypto';

import type { TransactionSql } from '../deps.ts';
import { HEROES_RATE_LIMITS, heroesRateWindow } from '../domain/heroAccess.ts';

/* D108, H5: per clock hour, how often one IP address presented proofs and how often one proof
   was checked. Only HMAC-SHA256 hashes with the server-only salt are stored; rows older than 24
   hours are removed here and by the hourly reconcile. */

export type RateKeys = { ip: string | null; proof: string | null };

const hash = (salt: string, value: string) =>
  createHmac('sha256', salt).update(value).digest('hex');

/**
 * The caller's address, from headers the platform sets and a client can't choose: Cloudflare's
 * cf-connecting-ip (in front of Supabase's cloud), then x-real-ip, then the right-most
 * x-forwarded-for entry (added by the last proxy). The left-most entries can be sent by anyone.
 */
export function clientIp(req: Request): string | null {
  const cf = req.headers.get('cf-connecting-ip')?.trim();
  if (cf) return cf;
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real;
  const forwarded = req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  return forwarded || null;
}

/** Records one hit for each known key; false when any of them is over its hourly limit. */
export async function withinRateLimit(
  tx: TransactionSql,
  salt: string,
  keys: RateKeys,
  now: string,
): Promise<boolean> {
  const window = heroesRateWindow(now);
  await tx`delete from admin.heroes_rate_limits
    where window_start < ${now}::timestamptz - interval '24 hours'`;
  let allowed = true;
  for (const kind of ['ip', 'proof'] as const) {
    const value = keys[kind];
    if (!value) continue;
    const [row] = await tx<{ hits: number }[]>`
      insert into admin.heroes_rate_limits (kind, key_hash, window_start)
      values (${kind}, ${hash(salt, `${kind}:${value}`)}, ${window})
      on conflict (kind, key_hash, window_start) do update
        set hits = heroes_rate_limits.hits + 1
      returning hits`;
    if (!row || row.hits > HEROES_RATE_LIMITS[kind]) allowed = false;
  }
  return allowed;
}

/**
 * The salt. Cloud projects must set HEROES_RATE_LIMIT_SALT (a long random value). Only the local
 * stack, which is reached over http, may fall back to a fixed development value.
 */
export function rateSalt(env: (name: string) => string | undefined): string | null {
  const salt = env('HEROES_RATE_LIMIT_SALT');
  if (salt && salt.length >= 16) return salt;
  return isLocalServer(env) ? 'local-development-only-salt' : null;
}

/** The local Supabase stack (http). Cloud projects are always https. */
export function isLocalServer(env: (name: string) => string | undefined): boolean {
  return (env('SUPABASE_URL') ?? '').startsWith('http://');
}
