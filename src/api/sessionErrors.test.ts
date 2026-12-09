import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthUnknownError,
} from '@supabase/supabase-js';

import { readSessionError } from './sessionErrors';

describe('what a failed session refresh means (D63)', () => {
  it.each([
    'refresh_token_not_found',
    'refresh_token_already_used',
    'session_expired',
    'user_not_found',
    'user_banned',
  ])('D63: the server saying %s means the session is gone', (code) => {
    expect(readSessionError(new AuthApiError('gone', 400, code))).toBe('gone');
  });

  it('D63: a missing session (what auth-js raises for session_not_found, or a refresh with none stored) is gone', () => {
    expect(readSessionError(new AuthSessionMissingError())).toBe('gone');
  });

  it('D63: an old-style 400 or 401 without a code means the session is gone', () => {
    expect(readSessionError(new AuthApiError('Invalid Refresh Token', 400, undefined))).toBe(
      'gone',
    );
    expect(readSessionError(new AuthApiError('Unauthorized', 401, undefined))).toBe('gone');
  });

  it('D34: no network or a server error is offline: nothing changes', () => {
    expect(readSessionError(new AuthRetryableFetchError('fetch failed', 0))).toBe('offline');
    expect(readSessionError(new AuthRetryableFetchError('bad gateway', 502))).toBe('offline');
  });

  it("D63: a rate limit or a filter's odd reply doesn't end the account", () => {
    expect(readSessionError(new AuthApiError('slow down', 429, 'over_request_rate_limit'))).toBe(
      'unknown',
    );
    expect(readSessionError(new AuthUnknownError('not JSON', new Error('x')))).toBe('unknown');
    expect(readSessionError(new Error('anything else'))).toBe('unknown');
  });
});
