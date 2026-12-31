import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from './database.types';
import { facebookOver, readCallback, type AuthSessionResult } from './facebookSignIn';

/* D105: Facebook through Supabase in the phone's browser. */

const BACK = 'biblesteps://auth-callback';

describe('readCallback', () => {
  it('D105: the one-time code', () => {
    expect(readCallback(`${BACK}?code=abc`)).toEqual({ code: 'abc' });
  });

  it('D105: a cancel on Facebook', () => {
    expect(
      readCallback(`${BACK}?error=access_denied&error_description=Permissions+error`),
    ).toEqual({ error: 'cancelled' });
  });

  it('D105: no email from Facebook', () => {
    expect(
      readCallback(
        `${BACK}?error=server_error&error_code=unexpected_failure&error_description=Error+getting+user+email+from+external+provider`,
      ),
    ).toEqual({ error: 'no_email' });
    expect(
      readCallback(`${BACK}#error=server_error&error_description=Error+getting+user+email`),
    ).toEqual({ error: 'no_email' });
  });

  it('D105: anything else is a plain failure', () => {
    expect(readCallback(`${BACK}?error=server_error`)).toEqual({ error: 'failed' });
    expect(readCallback('not a url')).toEqual({ error: 'failed' });
  });
});

function fakeSupabase(exchange: { data: unknown; error: unknown } = {
  data: { user: { id: 'u1', email: 'ani@example.com' } },
  error: null,
}) {
  const calls: { name: string; args: unknown }[] = [];
  const auth = {
    signInWithOAuth: (args: unknown) => {
      calls.push({ name: 'signInWithOAuth', args });
      return Promise.resolve({ data: { url: 'https://supabase.example/authorize' }, error: null });
    },
    exchangeCodeForSession: (code: unknown) => {
      calls.push({ name: 'exchange', args: code });
      return Promise.resolve(exchange);
    },
    refreshSession: () => {
      calls.push({ name: 'refresh', args: null });
      return Promise.resolve({ data: {}, error: null });
    },
  };
  return { client: { auth } as unknown as SupabaseClient<Database>, calls };
}

const browser = (result: AuthSessionResult) => ({
  redirectUrl: () => BACK,
  open: jest.fn(() => Promise.resolve(result)),
});

describe('facebookOver', () => {
  it('R26, D105: asks only for the public profile and email, then exchanges the code and drops the name', async () => {
    const { client, calls } = fakeSupabase();
    const b = browser({ type: 'success', url: `${BACK}?code=abc` });
    expect(await facebookOver(client, b).signIn()).toEqual({
      ok: true,
      value: { userId: 'u1', email: 'ani@example.com' },
    });
    expect(calls[0]?.args).toEqual({
      provider: 'facebook',
      options: { redirectTo: BACK, skipBrowserRedirect: true, scopes: 'public_profile email' },
    });
    expect(b.open).toHaveBeenCalledWith('https://supabase.example/authorize', BACK);
    expect(calls.map((c) => c.name)).toEqual(['signInWithOAuth', 'exchange', 'refresh']);
  });

  it('D105: closing the browser is a cancel', async () => {
    const { client, calls } = fakeSupabase();
    expect(await facebookOver(client, browser({ type: 'cancel' })).signIn()).toEqual({
      ok: false,
      error: { kind: 'cancelled' },
    });
    expect(calls.map((c) => c.name)).toEqual(['signInWithOAuth']);
  });

  it('D105: no email from Facebook', async () => {
    const { client } = fakeSupabase();
    const b = browser({ type: 'success', url: `${BACK}?error=server_error&error_description=no+email` });
    expect(await facebookOver(client, b).signIn()).toEqual({
      ok: false,
      error: { kind: 'no_email' },
    });
  });

  it('D105: a code the server refuses signs nobody in', async () => {
    const { client } = fakeSupabase({ data: { user: null }, error: new Error('bad') });
    const b = browser({ type: 'success', url: `${BACK}?code=abc` });
    expect(await facebookOver(client, b).signIn()).toEqual({ ok: false, error: { kind: 'failed' } });
  });
});
