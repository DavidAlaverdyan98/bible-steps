import { execFileSync } from 'node:child_process';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { FakeOAuth, FakePerson } from './fakeOAuth.ts';

/* D105: helpers for the local auth tests (scripts/auth-local-test.ts). Local stack only. */

export const API_URL = 'http://127.0.0.1:54321';
const MAILPIT_URL = 'http://127.0.0.1:54324';
export const REDIRECT = 'http://127.0.0.1:3000/auth-callback';

/** A phone: its own Supabase client with its own storage, PKCE as in the app. */
export function phone(publishableKey: string): SupabaseClient {
  const store = new Map<string, string>();
  return createClient(API_URL, publishableKey, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => void store.set(k, v),
        removeItem: (k) => void store.delete(k),
      },
    },
  });
}

/** Runs SQL in the local database as postgres; returns the rows as text. */
export function sql(query: string): string {
  return execFileSync(
    'docker',
    ['exec', '-i', 'supabase_db_bible-steps', 'psql', '-U', 'postgres', '-At', '-c', query],
    { encoding: 'utf8' },
  ).trim();
}

/** The browser part of a Google or Facebook sign-in, as the phone's auth session does it. */
export async function oauthSignIn(
  client: SupabaseClient,
  fake: FakeOAuth,
  provider: 'google' | 'facebook',
  person: FakePerson,
): Promise<{ userId: string | null; error: string | null }> {
  fake.next(person);
  const { data, error } = await client.auth.signInWithOAuth({
    provider,
    options: { redirectTo: REDIRECT, skipBrowserRedirect: true, scopes: 'email public_profile' },
  });
  if (error || !data.url) return { userId: null, error: error?.message ?? 'no url' };
  const toProvider = await fetch(data.url, { redirect: 'manual' });
  const providerUrl = new URL(toProvider.headers.get('location') ?? '');
  const back = new URL(providerUrl.searchParams.get('redirect_uri') ?? '');
  back.searchParams.set('code', 'fake-code');
  back.searchParams.set('state', providerUrl.searchParams.get('state') ?? '');
  const toApp = await fetch(back, { redirect: 'manual' });
  const appUrl = new URL(toApp.headers.get('location') ?? '');
  const code = appUrl.searchParams.get('code');
  if (!code) {
    const hash = new URLSearchParams(appUrl.hash.slice(1));
    return {
      userId: null,
      error:
        appUrl.searchParams.get('error_description') ?? hash.get('error_description') ?? 'no code',
    };
  }
  const session = await client.auth.exchangeCodeForSession(code);
  if (session.error) return { userId: null, error: session.error.message };
  return { userId: session.data.user?.id ?? null, error: null };
}

/** The newest code sent to this address (Mailpit), and the email's text. */
export async function lastCode(email: string): Promise<{ code: string; text: string } | null> {
  const list = (await (
    await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
  ).json()) as { messages: { ID: string }[] };
  const first = list.messages[0];
  if (!first) return null;
  const msg = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${first.ID}`)).json()) as {
    Text: string;
    HTML: string;
  };
  const code = /\b(\d{6})\b/.exec(msg.Text || msg.HTML)?.[1];
  return code ? { code, text: msg.Text || msg.HTML } : null;
}

export async function clearMail(): Promise<void> {
  await fetch(`${MAILPIT_URL}/api/v1/messages`, { method: 'DELETE' });
}
