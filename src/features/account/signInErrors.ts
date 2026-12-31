import type { EmailSignInError } from './emailFlow';

/* D105: one message per kind of sign-in error, for every way of signing in. None says whether an
   address has an account. */

type Failed = 'account.failed' | 'account.consentFailed';

const MESSAGES = {
  offline: 'account.offline',
  unavailable: 'account.unavailable',
  too_many: 'account.email.tooMany',
  bad_credentials: 'account.email.badCredentials',
  not_confirmed: 'account.email.notConfirmed',
  bad_code: 'account.email.badCode',
  weak_password: 'account.email.weakPassword',
  invalid_email: 'account.email.invalidEmail',
  password_short: 'account.email.passwordShort',
  password_long: 'account.email.passwordLong',
  no_email: 'account.facebook.noEmail',
} as const;

export type SignInErrorKey = (typeof MESSAGES)[keyof typeof MESSAGES] | Failed;

/** The message key for an error; null when nothing is shown (Apple or Google cancelled). */
export function signInErrorKey(
  error: EmailSignInError,
  failed: Failed = 'account.failed',
): SignInErrorKey | null {
  if (error.kind === 'cancelled') return null;
  return error.kind in MESSAGES ? MESSAGES[error.kind as keyof typeof MESSAGES] : failed;
}
