import type { SupabaseClient } from '@supabase/supabase-js';

import { err, ok, type Result } from '@/lib/result';

import type { User } from './backend';
import type { Database } from './database.types';

/* Facebook sign-in (D105) through Supabase in the phone's browser: no Facebook SDK, no tracking,
   no native code. PKCE: Supabase sends the browser back to the app with a one-time code, which
   only this phone (holding the code verifier) can exchange for a session. */

export type FacebookError =
  | { kind: 'cancelled' }
  /** Facebook gave no email (the person hid it, or the account has none). */
  | { kind: 'no_email' }
  | { kind: 'offline' }
  | { kind: 'failed' };

/** What expo-web-browser's openAuthSessionAsync returns, reduced. */
export type AuthSessionResult = { type: 'success'; url: string } | { type: 'cancel' };

export type AuthBrowser = {
  /** The address Supabase sends the browser back to (biblesteps://auth-callback). */
  redirectUrl: () => string;
  open: (url: string, redirectUrl: string) => Promise<AuthSessionResult>;
};

export type FacebookApi = { signIn(): Promise<Result<User, FacebookError>> };

/** Reads the address the browser came back to. Exported for tests. */
export function readCallback(
  url: string,
): { code: string } | { error: 'cancelled' | 'no_email' | 'failed' } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { error: 'failed' };
  }
  const query = parsed.searchParams;
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  const read = (key: string) => query.get(key) ?? hash.get(key);
  const code = query.get('code');
  if (code) return { code };
  const error = read('error') ?? '';
  const description = (read('error_description') ?? '').toLowerCase();
  if (error === 'access_denied') return { error: 'cancelled' };
  // Supabase: "Error getting user email from external provider".
  if (description.includes('email')) return { error: 'no_email' };
  return { error: 'failed' };
}

export function facebookOver(supabase: SupabaseClient<Database>, browser: AuthBrowser): FacebookApi {
  return {
    async signIn() {
      try {
        const redirectTo = browser.redirectUrl();
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'facebook',
          // R26: only the public profile Facebook always includes, and the email.
          options: { redirectTo, skipBrowserRedirect: true, scopes: 'public_profile email' },
        });
        if (error || !data.url) return err({ kind: 'failed' });
        const result = await browser.open(data.url, redirectTo);
        if (result.type !== 'success') return err({ kind: 'cancelled' });
        const back = readCallback(result.url);
        if ('error' in back) return err({ kind: back.error });
        const session = await supabase.auth.exchangeCodeForSession(back.code);
        if (session.error || !session.data.user) return err({ kind: 'failed' });
        const user = session.data.user;
        // The first token still carries Facebook's name; a fresh one is read from the database,
        // which keeps none (D105, R26). Offline it can wait for the next refresh.
        await supabase.auth.refreshSession().catch(() => undefined);
        return ok({ userId: user.id, email: user.email ?? null });
      } catch {
        return err({ kind: 'offline' });
      }
    },
  };
}
