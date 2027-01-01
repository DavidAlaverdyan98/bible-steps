// GENERATED – do not edit. Copied from src/domain/beforeAccount.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { BEFORE_ACCOUNT_DAYS, BEFORE_ACCOUNT_MAX_AGE_DAYS } from './config.ts';

/* D104: lessons made on the phone before its account existed. They count in full (no 48-hour
   window, R31, D12) while the account is new, so learning first and signing up later keeps the
   streak. The account's creation time is the server's own, never the phone's. */

const MS_PER_DAY = 24 * 3_600_000;

/**
 * Whether a result finished at `finished` (milliseconds, the server-checked time) gets the
 * `before_account` exception: finished before the account was made, the account at most
 * BEFORE_ACCOUNT_DAYS old and the result at most BEFORE_ACCOUNT_MAX_AGE_DAYS old, at `now`.
 */
export function isBeforeAccount(
  finished: number,
  now: string,
  accountCreatedAt: string | undefined,
): boolean {
  if (accountCreatedAt === undefined) return false;
  const created = Date.parse(accountCreatedAt);
  const at = Date.parse(now);
  if (Number.isNaN(created) || Number.isNaN(at) || Number.isNaN(finished)) return false;
  if (created > at || at - created > BEFORE_ACCOUNT_DAYS * MS_PER_DAY) return false;
  return finished < created && at - finished <= BEFORE_ACCOUNT_MAX_AGE_DAYS * MS_PER_DAY;
}
