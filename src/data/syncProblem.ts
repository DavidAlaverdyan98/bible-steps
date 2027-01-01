import type { ApiError } from '@/api/backend';
import type { SyncProblem } from '@/state/server';

/* Why a sync stopped, and whether trying again can help (D100, D101). */

/** D101: a server older than D101 refuses the whole upload for one result it can't read. */
export function refusedUpload(error: ApiError): boolean {
  return error.kind === 'server' && error.status === 400 && error.code === 'invalid_request';
}

/** Network and server trouble pass; a refused session or a bad request won't fix itself. */
export function retryable(error: ApiError): boolean {
  if (error.kind === 'offline') return true;
  if (error.kind !== 'server') return false;
  return error.status === undefined || error.status >= 500 || error.status === 429;
}

/**
 * D100: why a sync didn't finish, for S09's note. A call that never got an answer is `offline` only
 * when the phone itself has no network; otherwise the server is out of reach.
 */
export async function problemOf(
  error: ApiError,
  isOnline?: () => Promise<boolean>,
): Promise<SyncProblem> {
  switch (error.kind) {
    case 'offline': {
      if (!isOnline) return 'offline';
      const online = await isOnline().catch(() => false);
      return online ? 'unreachable' : 'offline';
    }
    case 'unauthorized':
      return 'signed_out';
    case 'server':
      return retryable(error) ? 'server' : 'refused';
    default:
      return 'refused';
  }
}

/** For the development log: the kind of failure, never any data. */
export function describe(error: ApiError): string {
  if (error.kind !== 'server') return error.kind;
  return ['server', error.status, error.code].filter((part) => part !== undefined).join(' ');
}
