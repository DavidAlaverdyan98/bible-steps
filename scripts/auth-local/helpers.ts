import { execFileSync } from 'node:child_process';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/* D105: helpers for the local auth tests (scripts/auth-local-test.ts). Local stack only. */

export const API_URL = 'http://127.0.0.1:54321';
const MAILPIT_URL = 'http://127.0.0.1:54324';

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
