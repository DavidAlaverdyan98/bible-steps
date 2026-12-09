// GENERATED – do not edit. Copied from src/domain/ownership.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { isUnsent } from './preview.ts';
import type { SessionResult } from './types.ts';

/* D63, D18: whose unsent lessons are whose on a phone that more than one account has used.
   A lesson without an owner was made before any sign-up and goes to the first account (D18). An
   owner is set when an account ends on the phone (deleted elsewhere, or its session revoked) while
   the lesson is still unsent; only that account may send it later. Sign-out and Cancel on new
   terms clear everything instead (D59, D63). */

type Owned = Pick<SessionResult, 'sync'> & { owner?: string };

/** Whether `userId` (null: signed out) may see and send this result. */
function belongs(r: Owned, userId: string | null): boolean {
  return r.owner === undefined || r.owner === userId;
}

/** D63: the results shown to and sent for `userId`; signed out, only those without an owner. */
export function visibleTo<T extends Owned>(results: readonly T[], userId: string | null): T[] {
  return results.filter((r) => belongs(r, userId));
}

/** D63: the unsent results of other accounts, which the app offers to delete after sign-in. */
export function fromOtherAccounts<T extends Owned>(results: readonly T[], userId: string): T[] {
  return results.filter((r) => !belongs(r, userId) && isUnsent(r));
}

/**
 * D63: what stays when `userId`'s account ends on this phone: unsent results, marked with their
 * account (a mark already there is kept) and back to `local`; judged ones go with the account.
 */
export function keptAfterAccountEnds<T extends Owned>(results: readonly T[], userId: string): T[] {
  return results.filter(isUnsent).map((r) => ({ ...r, sync: 'local', owner: r.owner ?? userId }));
}
