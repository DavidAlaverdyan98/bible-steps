import { isAuthApiError, isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';

import type { Lang } from '@/domain/languages.ts';
import { err, ok, type Result } from '@/lib/result';

import type { User } from './backend';
import type { Database } from './database.types';

/* Email and password sign-in through Supabase Auth (D105). Codes, never links: the 6-digit code
   in the email is checked with verifyOtp. Errors are reduced to a few kinds, so the screens never
   say whether an address has an account. */

export type EmailAuthError =
  | { kind: 'offline' }
  /** A rate limit: too many tries, or a code asked for again too soon. */
  | { kind: 'too_many' }
  /** Wrong email or password, or no such account: one answer for both. */
  | { kind: 'bad_credentials' }
  /** The password was right but the address isn't confirmed yet. */
  | { kind: 'not_confirmed' }
  /** A wrong or expired code. */
  | { kind: 'bad_code' }
  /** The server refused the new password (too weak, or the same as before). */
  | { kind: 'weak_password' }
  | { kind: 'server' };

export type CodePurpose = 'signup' | 'recovery';

export type EmailAuthApi = {
  /** Sends a code. The same answer whether or not the address already has an account. */
  signUp(email: string, password: string, lang: Lang): Promise<Result<true, EmailAuthError>>;
  /** Checks a code; it signs in (sign-up confirmed, or a reset started). */
  verifyCode(email: string, code: string, purpose: CodePurpose): Promise<Result<User, EmailAuthError>>;
  signIn(email: string, password: string): Promise<Result<User, EmailAuthError>>;
  resendSignUp(email: string): Promise<Result<true, EmailAuthError>>;
  /** "Forgot password": the same answer whether or not the address has an account. */
  sendResetCode(email: string): Promise<Result<true, EmailAuthError>>;
  /** After a reset code: the new password for the signed-in user. */
  setPassword(password: string): Promise<Result<true, EmailAuthError>>;
  /**
   * Settings: checks the current password by signing in with it again, which also makes the
   * session recent, so "Secure password change" never asks for a new sign-in, however old the
   * last one was.
   */
  changePassword(current: string, next: string): Promise<Result<true, EmailAuthError>>;
  /** True when the signed-in account was made with email and password. */
  usesPassword(): Promise<boolean>;
  /** The language of the code emails, kept with the account (D105). Never fails. */
  setLanguage(lang: Lang): Promise<void>;
};

const TOO_MANY = new Set([
  'over_request_rate_limit',
  'over_email_send_rate_limit',
  'over_sms_send_rate_limit',
]);

/** Exported for tests. */
export function readEmailAuthError(error: unknown): EmailAuthError {
  if (isAuthRetryableFetchError(error)) return { kind: 'offline' };
  if (!isAuthApiError(error)) return { kind: 'server' };
  const code = error.code ?? '';
  if (error.status === 429 || TOO_MANY.has(code)) return { kind: 'too_many' };
  if (code === 'email_not_confirmed') return { kind: 'not_confirmed' };
  if (code === 'invalid_credentials' || code === 'user_not_found') return { kind: 'bad_credentials' };
  if (code === 'otp_expired' || code === 'otp_disabled') return { kind: 'bad_code' };
  if (code === 'weak_password' || code === 'same_password') return { kind: 'weak_password' };
  return { kind: 'server' };
}

const toUser = (u: { id: string; email?: string | undefined }): User => ({
  userId: u.id,
  email: u.email ?? null,
});

async function attempt<T>(run: () => Promise<Result<T, EmailAuthError>>) {
  try {
    return await run();
  } catch {
    return err<EmailAuthError>({ kind: 'offline' });
  }
}

export function emailAuthOver(supabase: SupabaseClient<Database>): EmailAuthApi {
  const auth = supabase.auth;
  return {
    signUp: (email, password, lang) =>
      attempt(async () => {
        const { error } = await auth.signUp({ email, password, options: { data: { lang } } });
        if (!error) return ok(true as const);
        // Servers set to auto-confirm phones answer this; the screen must not tell (D105).
        if (isAuthApiError(error) && error.code === 'user_already_exists') return ok(true as const);
        return err(readEmailAuthError(error));
      }),
    verifyCode: (email, code, purpose) =>
      attempt(async () => {
        const { data, error } = await auth.verifyOtp({ email, token: code, type: purpose });
        if (error) return err(readEmailAuthError(error));
        return data.user ? ok(toUser(data.user)) : err({ kind: 'server' });
      }),
    signIn: (email, password) =>
      attempt(async () => {
        const { data, error } = await auth.signInWithPassword({ email, password });
        if (error) return err(readEmailAuthError(error));
        return ok(toUser(data.user));
      }),
    resendSignUp: (email) =>
      attempt(async () => {
        const { error } = await auth.resend({ type: 'signup', email });
        return error ? err(readEmailAuthError(error)) : ok(true as const);
      }),
    sendResetCode: (email) =>
      attempt(async () => {
        const { error } = await auth.resetPasswordForEmail(email);
        return error ? err(readEmailAuthError(error)) : ok(true as const);
      }),
    setPassword: (password) =>
      attempt(async () => {
        const { error } = await auth.updateUser({ password });
        return error ? err(readEmailAuthError(error)) : ok(true as const);
      }),
    changePassword: (current, next) =>
      attempt(async () => {
        const { data } = await auth.getSession();
        const email = data.session?.user.email;
        if (!email) return err({ kind: 'bad_credentials' });
        const check = await auth.signInWithPassword({ email, password: current });
        if (check.error) return err(readEmailAuthError(check.error));
        const { error } = await auth.updateUser({ password: next });
        return error ? err(readEmailAuthError(error)) : ok(true as const);
      }),
    async usesPassword() {
      try {
        const { data } = await auth.getSession();
        const providers: unknown = data.session?.user.app_metadata.providers;
        return Array.isArray(providers) && providers.includes('email');
      } catch {
        return false;
      }
    },
    async setLanguage(lang) {
      try {
        const { data } = await auth.getSession();
        if (!data.session || data.session.user.user_metadata.lang === lang) return;
        await auth.updateUser({ data: { lang } });
      } catch {
        // The emails fall back to all three languages.
      }
    },
  };
}
