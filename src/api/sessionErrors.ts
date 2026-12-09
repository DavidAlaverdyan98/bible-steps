import { isAuthApiError, isAuthRetryableFetchError } from '@supabase/supabase-js';

/** The server's answers that mean a session no longer exists (the account ends here, D63). */
const GONE_CODES = new Set([
  'refresh_token_not_found',
  'refresh_token_already_used',
  'session_not_found',
  'session_expired',
  'user_not_found',
  'user_banned',
]);

/**
 * What a failed session check means. Only `gone` may end the account on this phone (D63); `offline`
 * (no network, 5xx) and `unknown` (a rate limit, a proxy's odd reply) leave everything as it is.
 */
export function readSessionError(error: unknown): 'gone' | 'offline' | 'unknown' {
  if (isAuthRetryableFetchError(error)) return 'offline';
  if (isAuthApiError(error)) {
    if (error.code !== undefined) return GONE_CODES.has(error.code) ? 'gone' : 'unknown';
    // Older servers answer a dead refresh token with a bare 400 or 401.
    return error.status === 400 || error.status === 401 ? 'gone' : 'unknown';
  }
  return 'unknown';
}
