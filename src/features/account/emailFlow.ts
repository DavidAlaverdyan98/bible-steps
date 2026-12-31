import type { EmailAuthApi, EmailAuthError } from '@/api/emailAuth';
import type { FacebookApi, FacebookError } from '@/api/facebookSignIn';
import { emailLooksValid, normalizeEmail, passwordProblem } from '@/domain/emailAuth.ts';
import type { Lang } from '@/domain/languages.ts';
import { err, ok, type Result } from '@/lib/result';

import { finishSignIn, type AccountDeps, type FlowError, type SignInOutcome } from './accountFlow';

/* Email and Facebook sign-in (D105). Both end in finishSignIn, as Apple and Google do: the same
   consent and age boxes (D58), "Not now" (D104) and saved lessons going to the account. */

export type EmailFlowError =
  | EmailAuthError
  | FacebookError
  | { kind: 'invalid_email' }
  | { kind: 'password_short' }
  | { kind: 'password_long' };

export type EmailSignInError = FlowError | EmailFlowError;

type Mode = 'sign_up' | 'sign_in';

function checkInput(email: string, password?: string): EmailFlowError | null {
  if (!emailLooksValid(email)) return { kind: 'invalid_email' };
  if (password === undefined) return null;
  const problem = passwordProblem(password);
  if (problem === 'too_short') return { kind: 'password_short' };
  if (problem === 'too_long') return { kind: 'password_long' };
  return null;
}

/** Sign-up: sends a code. The answer is the same whether or not the address has an account. */
export async function emailSignUp(
  api: EmailAuthApi,
  email: string,
  password: string,
  lang: Lang,
): Promise<Result<'code_sent', EmailFlowError>> {
  const bad = checkInput(email, password);
  if (bad) return err(bad);
  const sent = await api.signUp(normalizeEmail(email), password, lang);
  return sent.ok ? ok('code_sent') : sent;
}

/**
 * The sign-up code: confirms the address and signs in, then saves the password the person typed.
 * Confirming clears whatever password the address had (the D105 migration): someone else may have
 * signed up with this address first, and only the owner, who has the code, sets the password.
 */
export async function emailConfirm(
  deps: AccountDeps,
  api: EmailAuthApi,
  email: string,
  code: string,
  password: string,
  mode: Mode,
): Promise<Result<SignInOutcome, EmailSignInError>> {
  const user = await api.verifyCode(normalizeEmail(email), code, 'signup');
  if (!user.ok) return user;
  const saved = await api.setPassword(password);
  if (!saved.ok) {
    // The address is confirmed; "Forgot password" sets a password later.
    await deps.backend.signOut();
    return saved;
  }
  return finishSignIn(deps, user.value, mode);
}

/**
 * Sign-in. A wrong password and an unknown address get the same answer. Only someone who typed
 * the right password learns that the address isn't confirmed yet; a new code is then sent.
 */
export async function emailSignIn(
  deps: AccountDeps,
  api: EmailAuthApi,
  email: string,
  password: string,
  mode: Mode,
): Promise<Result<SignInOutcome, EmailSignInError>> {
  if (!emailLooksValid(email)) return err({ kind: 'bad_credentials' });
  const address = normalizeEmail(email);
  const user = await api.signIn(address, password);
  if (!user.ok) {
    if (user.error.kind === 'not_confirmed') await api.resendSignUp(address);
    return user;
  }
  return finishSignIn(deps, user.value, mode);
}

/** "Forgot password": sends a code if the address has an account; the answer is always the same. */
export async function emailSendReset(
  api: EmailAuthApi,
  email: string,
): Promise<Result<'code_sent', EmailFlowError>> {
  const bad = checkInput(email);
  if (bad) return err(bad);
  const sent = await api.sendResetCode(normalizeEmail(email));
  return sent.ok ? ok('code_sent') : sent;
}

/**
 * The reset code and the new password: checks the code (which signs in), saves the password, then
 * finishes the sign-in. An account made with Google, Apple or Facebook gets a password this way.
 * If the password can't be saved, the half-finished sign-in is undone.
 */
export async function emailResetPassword(
  deps: AccountDeps,
  api: EmailAuthApi,
  email: string,
  code: string,
  password: string,
  mode: Mode,
): Promise<Result<SignInOutcome, EmailSignInError>> {
  const bad = checkInput(email, password);
  if (bad) return err(bad);
  const user = await api.verifyCode(normalizeEmail(email), code, 'recovery');
  if (!user.ok) return user;
  const saved = await api.setPassword(password);
  if (!saved.ok) {
    await deps.backend.signOut();
    return saved;
  }
  return finishSignIn(deps, user.value, mode);
}

/** Resends whichever code the person is waiting for. */
export function emailResend(
  api: EmailAuthApi,
  email: string,
  purpose: 'signup' | 'recovery',
): Promise<Result<true, EmailAuthError>> {
  const address = normalizeEmail(email);
  return purpose === 'signup' ? api.resendSignUp(address) : api.sendResetCode(address);
}

/** Settings → Change password: the current one, then the new one. */
export async function changePassword(
  api: EmailAuthApi,
  current: string,
  next: string,
): Promise<Result<true, EmailFlowError>> {
  const problem = passwordProblem(next);
  if (problem === 'too_short') return err({ kind: 'password_short' });
  if (problem === 'too_long') return err({ kind: 'password_long' });
  return api.changePassword(current, next);
}

/** Facebook in the phone's browser, then the same steps as every sign-in. */
export async function facebookSignIn(
  deps: AccountDeps,
  api: FacebookApi,
  mode: Mode,
): Promise<Result<SignInOutcome, EmailSignInError>> {
  const user = await api.signIn();
  if (!user.ok) return user;
  return finishSignIn(deps, user.value, mode);
}
