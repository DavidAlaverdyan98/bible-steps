import { AuthApiError, AuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';

import type { Database } from './database.types';
import { emailAuthOver, readEmailAuthError } from './emailAuth';

/* D105: what the server's answers mean, and the steps each call takes. */

type Reply = { data?: unknown; error: unknown };

function fakeAuth(replies: Record<string, Reply | Reply[]>) {
  const calls: { name: string; args: unknown }[] = [];
  const answer = (name: string) => (args: unknown) => {
    calls.push({ name, args });
    const r = replies[name];
    const reply = Array.isArray(r) ? r.shift() : r;
    return Promise.resolve(reply ?? { data: {}, error: null });
  };
  const names = [
    'signUp',
    'verifyOtp',
    'signInWithPassword',
    'resend',
    'resetPasswordForEmail',
    'updateUser',
    'getSession',
  ];
  const auth = Object.fromEntries(names.map((n) => [n, answer(n)]));
  const client = { auth } as unknown as SupabaseClient<Database>;
  return { api: emailAuthOver(client), calls };
}

const session = (providers: string[], lang?: string) => ({
  data: {
    session: {
      user: {
        email: 'ani@example.com',
        app_metadata: { providers },
        user_metadata: lang ? { lang } : {},
      },
    },
  },
  error: null,
});

describe('readEmailAuthError', () => {
  it.each([
    [new AuthApiError('x', 400, 'invalid_credentials'), 'bad_credentials'],
    [new AuthApiError('x', 400, 'email_not_confirmed'), 'not_confirmed'],
    [new AuthApiError('x', 403, 'otp_expired'), 'bad_code'],
    [new AuthApiError('x', 429, 'over_request_rate_limit'), 'too_many'],
    [new AuthApiError('x', 429, 'over_email_send_rate_limit'), 'too_many'],
    [new AuthApiError('x', 429, undefined), 'too_many'],
    [new AuthApiError('x', 422, 'weak_password'), 'weak_password'],
    [new AuthApiError('x', 422, 'same_password'), 'weak_password'],
    [new AuthApiError('x', 500, 'unexpected_failure'), 'server'],
    [new AuthRetryableFetchError('x', 503), 'offline'],
    [new Error('x'), 'server'],
  ])('D105: %#: %s', (error, kind) => {
    expect(readEmailAuthError(error)).toEqual({ kind });
  });
});

describe('emailAuthOver', () => {
  it('D105: sign-up sends the app language, and "already registered" looks like a new sign-up', async () => {
    const { api, calls } = fakeAuth({
      signUp: { error: new AuthApiError('User already registered', 422, 'user_already_exists') },
    });
    expect(await api.signUp('ani@example.com', 'long-pass-1', 'hy')).toEqual({
      ok: true,
      value: true,
    });
    expect(calls[0]?.args).toEqual({
      email: 'ani@example.com',
      password: 'long-pass-1',
      options: { data: { lang: 'hy' } },
    });
  });

  it('D105: a code is checked with verifyOtp, for sign-up or recovery', async () => {
    const { api, calls } = fakeAuth({
      verifyOtp: { data: { user: { id: 'u1', email: 'ani@example.com' } }, error: null },
    });
    expect(await api.verifyCode('ani@example.com', '123456', 'recovery')).toEqual({
      ok: true,
      value: { userId: 'u1', email: 'ani@example.com' },
    });
    expect(calls[0]?.args).toEqual({ email: 'ani@example.com', token: '123456', type: 'recovery' });
  });

  it('D105: change password signs in with the current one first, so an old session never blocks it', async () => {
    const { api, calls } = fakeAuth({ getSession: session(['email']) });
    expect(await api.changePassword('old-pass-1', 'new-pass-1')).toEqual({ ok: true, value: true });
    expect(calls.map((c) => c.name)).toEqual(['getSession', 'signInWithPassword', 'updateUser']);
    expect(calls[1]?.args).toEqual({ email: 'ani@example.com', password: 'old-pass-1' });
    expect(calls[2]?.args).toEqual({ password: 'new-pass-1' });
  });

  it('D105: a wrong current password changes nothing', async () => {
    const { api, calls } = fakeAuth({
      getSession: session(['email']),
      signInWithPassword: { error: new AuthApiError('x', 400, 'invalid_credentials') },
    });
    expect(await api.changePassword('wrong-pass', 'new-pass-1')).toEqual({
      ok: false,
      error: { kind: 'bad_credentials' },
    });
    expect(calls.map((c) => c.name)).not.toContain('updateUser');
  });

  it('D105: Change password is offered only to accounts made with email', async () => {
    expect(await fakeAuth({ getSession: session(['email', 'google']) }).api.usesPassword()).toBe(
      true,
    );
    expect(await fakeAuth({ getSession: session(['facebook']) }).api.usesPassword()).toBe(false);
  });

  it('D105: the email language is saved only when it changed, and never fails', async () => {
    const same = fakeAuth({ getSession: session(['email'], 'ru') });
    await same.api.setLanguage('ru');
    expect(same.calls.map((c) => c.name)).toEqual(['getSession']);
    const changed = fakeAuth({ getSession: session(['email'], 'ru') });
    await changed.api.setLanguage('en');
    expect(changed.calls[1]?.args).toEqual({ data: { lang: 'en' } });
    const offline = fakeAuth({ getSession: { error: null, data: { session: null } } });
    await expect(offline.api.setLanguage('en')).resolves.toBeUndefined();
  });
});
