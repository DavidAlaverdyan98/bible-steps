import type { ApiError, Backend, IdToken, Provider, User } from '@/api/backend';
import type { SignInError } from '@/api/nativeSignIn';
import type { SyncEngine, SyncOutcome } from '@/data/sync';
import { TERMS_VERSION } from '@/domain/config.ts';
import type { Lang } from '@/domain/languages.ts';
import { consentNeeded } from '@/domain/consent.ts';
import { fromOtherAccounts } from '@/domain/ownership.ts';
import { isUnsent } from '@/domain/preview.ts';
import type { LocalDate } from '@/domain/time.ts';
import { log } from '@/lib/log';
import { err, ok, type Result } from '@/lib/result';
import type { createAccountStore } from '@/state/account';
import type { createLampChoiceStore } from '@/state/lampChoice';
import type { createProgressStore } from '@/state/progress';
import type { createServerStore } from '@/state/server';
import type { createSettingsStore } from '@/state/settings';
import { sendLocalCourses } from '../courses/courseFlow';
import { forgetPushToken } from '../push/pushFlow';
import { noteSavedLessons } from './savedLessons';

/* Signing in, consent and signing out (R25–R27, D18, D34, D56–D59). The server, the native sign-in
   sheets, the clock and the stores are passed in, so tests can run every path with fakes. */

export type AccountDeps = {
  backend: Backend;
  idToken: (provider: Provider) => Promise<Result<IdToken, SignInError>>;
  signOutNative: () => Promise<void>;
  /** D105: the language of the account's code emails; never fails. */
  setAuthLanguage?: (lang: Lang) => Promise<void>;
  stores: {
    account: ReturnType<typeof createAccountStore>;
    progress: ReturnType<typeof createProgressStore>;
    settings: ReturnType<typeof createSettingsStore>;
    server: ReturnType<typeof createServerStore>;
    /** D92: the lamp each account chose on this phone; forgotten when its account is deleted. */
    lamps: ReturnType<typeof createLampChoiceStore>;
  };
  /** The sync engine (src/data/sync.ts), built on the same stores and server. */
  sync: Pick<SyncEngine, 'syncNow' | 'reset'>;
  now: () => Date;
  today: () => LocalDate;
};

export type FlowError = SignInError | ApiError;

/** 'done': signed in with consent. 'consent': S11 must show the checkboxes first (D57, D58). */
export type SignInOutcome = 'done' | 'consent';

/**
 * After any sign-in (Apple, Google, email, Facebook): reads the profile, then consent and the
 * saved lessons as D58 and D104 say. Exported for emailFlow.ts.
 */
export async function finishSignIn(
  deps: AccountDeps,
  user: User,
  mode: 'sign_up' | 'sign_in',
): Promise<Result<SignInOutcome, FlowError>> {
  const profile = await deps.backend.readProfile();
  if (!profile.ok) {
    await deps.backend.signOut();
    return profile;
  }
  const need = consentNeeded(profile.value, TERMS_VERSION);
  const { account } = deps.stores;
  // D104: set before the account can sync, so no saved lesson leaves before the note.
  if (need === 'none') noteSavedLessons(deps, user.userId);
  account.getState().signedIn(user.userId, user.email, need);
  account.getState().setProfile(profile.value);
  if (need === 'none') {
    await afterConsent(deps, profile.value);
    return ok('done');
  }
  if (mode === 'sign_up') return acceptConsent(deps);
  return ok('consent');
}

/**
 * S11's Apple or Google button. In 'sign_up' mode the three boxes were ticked on this screen, so
 * consent is saved at once; in 'sign_in' mode (S01) an account without consent asks first.
 */
export async function signIn(
  deps: AccountDeps,
  provider: Provider,
  mode: 'sign_up' | 'sign_in',
): Promise<Result<SignInOutcome, FlowError>> {
  const token = await deps.idToken(provider);
  if (!token.ok) return token;
  const user = await deps.backend.signIn(token.value);
  if (!user.ok) return user;
  return finishSignIn(deps, user.value, mode);
}

/** D81: dev-only sign-in for local Docker Supabase test accounts (same consent & sync flow). */
export async function signInLocalDev(
  deps: AccountDeps,
  credentials: { email: string; password: string },
  mode: 'sign_up' | 'sign_in',
): Promise<Result<SignInOutcome, FlowError>> {
  if (!deps.backend.signInLocalDev) return err({ kind: 'unavailable' });
  const user = await deps.backend.signInLocalDev(credentials.email, credentials.password);
  if (!user.ok) return user;
  return finishSignIn(deps, user.value, mode);
}

/** The three boxes ticked after sign-in (or on S11 in sign-up mode): saved on the server (R27). */
export async function acceptConsent(deps: AccountDeps): Promise<Result<SignInOutcome, FlowError>> {
  const { account, settings } = deps.stores;
  const first = account.getState().consent === 'first';
  const s = settings.getState();
  // D58: a new account takes this phone's goal and language; an existing one keeps its own.
  const profile = await deps.backend.updateProfile({
    acceptConsent: true,
    ...(first && { dailyGoal: s.dailyGoal }),
    ...(first && s.uiLanguage !== null && { uiLanguage: s.uiLanguage }),
  });
  if (!profile.ok) return profile;
  // D104: an existing account renewing its terms: the note first, as at sign-in.
  const userId = account.getState().userId;
  if (!first && userId !== null) noteSavedLessons(deps, userId);
  account.getState().consentGiven();
  account.getState().setProfile(profile.value);
  await afterConsent(deps, profile.value);
  return ok('done');
}

/**
 * D59: the unsent lessons Cancel on the checkboxes would lose (the app asks first). A brand-new
 * account's Cancel keeps this phone's lessons (D58), so it loses none.
 */
export function unsavedBeforeCancel(deps: AccountDeps): number {
  const { account, progress } = deps.stores;
  if (account.getState().consent === 'first') return 0;
  return progress.getState().results.filter(isUnsent).length;
}

/**
 * Cancel on the checkboxes (D58): a new account that never consented is deleted and this phone's
 * own lessons (made before it) stay; an existing account with old terms is signed out and this
 * phone is cleared, as at sign-out (D63).
 */
export async function cancelConsent(deps: AccountDeps): Promise<Result<true, ApiError>> {
  const { account } = deps.stores;
  const { userId, consent } = account.getState();
  if (consent === 'new_terms') {
    await signOut(deps);
    return ok(true);
  }
  if (!userId || consent !== 'first') return err({ kind: 'unauthorized' });
  // A lost reply may mean deletion succeeded. The server treats an already
  // deleted user as success. Only retry under the original account.
  const sameAccount = () =>
    account.getState().userId === userId && account.getState().consent === 'first';
  const remove = async (): Promise<Result<true, ApiError>> => {
    const user = await deps.backend.currentUser();
    if (!user.ok) return user;
    if (user.value?.userId !== userId || !sameAccount()) return err({ kind: 'unauthorized' });
    return deps.backend.deleteAccount();
  };
  let deleted = await remove();
  if (!deleted.ok && deleted.error.kind === 'unauthorized' && sameAccount()) {
    const fresh = await deps.backend.refreshSession();
    if (!fresh.ok) return fresh;
    deleted = await remove();
  }
  if (!deleted.ok) return deleted;
  if (!sameAccount()) return err({ kind: 'unauthorized' });
  await deps.backend.signOut();
  if (sameAccount()) account.getState().resetAll();
  await signOutNativeSafely(deps);
  return ok(true);
}

async function afterConsent(
  deps: AccountDeps,
  profile: { dailyGoal: 5 | 10 | 15 | 20; uiLanguage: Lang | null },
): Promise<void> {
  const { settings } = deps.stores;
  const restoring = !settings.getState().onboardingDone;
  // D58: the account's goal and language win (for a new account they are this phone's anyway).
  const s = settings.getState();
  if (s.dailyGoal !== profile.dailyGoal) s.setDailyGoal(profile.dailyGoal, deps.today());
  if (profile.uiLanguage !== null && s.uiLanguage !== profile.uiLanguage) {
    s.setUiLanguage(profile.uiLanguage);
  }
  // D105: the code emails come in the app's language (in the background: never holds sign-in).
  const lang = settings.getState().uiLanguage;
  if (lang !== null) void deps.setAuthLanguage?.(lang);
  // D18: what was done before the account is sent under it, with the normal checks.
  const reply = await syncPending(deps);
  // R5: courses added on this phone before the account go to it too.
  if (reply.ok) await sendLocalCourses(deps, reply.value.state.courses);
  if (restoring && reply.ok) {
    const at = deps.now().toISOString();
    const courses = reply.value.state.courses.filter((c) => c.active);
    for (const c of courses) settings.getState().addCourse(c.courseId, c.addedAt ?? at);
    if (courses.length > 0) settings.getState().completeOnboarding();
  }
}

/** Sends what waits now and saves the verdicts and the official snapshot (R29). */
export function syncPending(deps: AccountDeps): Promise<SyncOutcome> {
  return deps.sync.syncNow();
}

const pushing = new WeakMap<AccountDeps, Promise<void>>();

/**
 * D1: a goal or language change made on this phone is saved on the server when possible. One
 * request at a time; a change made meanwhile goes in the next one.
 */
export function pushProfile(deps: AccountDeps): Promise<void> {
  const running = pushing.get(deps);
  const next = (running ?? Promise.resolve()).then(() => sendProfile(deps));
  pushing.set(deps, next);
  return next;
}

async function sendProfile(deps: AccountDeps): Promise<void> {
  const { account } = deps.stores;
  const userId = account.getState().userId;
  const change = account.getState().profileToSend;
  if (
    userId === null ||
    !change ||
    !account.getState().checked ||
    account.getState().consent !== 'none'
  )
    return;
  let reply = await deps.backend.updateProfile(change);
  if (!reply.ok && reply.error.kind === 'unauthorized') {
    const fresh = await deps.backend.refreshSession();
    if (account.getState().userId !== userId) return;
    if (!fresh.ok) return;
    reply = await deps.backend.updateProfile(change);
  }
  if (account.getState().userId !== userId) return;
  if (reply.ok) account.getState().profileSent(change);
  // D105: a new app language also changes the language of the code emails.
  if (reply.ok && change.uiLanguage !== undefined) void deps.setAuthLanguage?.(change.uiLanguage);
}

/**
 * D59, step 1: tries one sync, then counts the results that would be lost. 0 means sign out at
 * once; otherwise the app asks "Cancel" or "Sign out and lose them".
 */
export async function unsavedBeforeSignOut(deps: AccountDeps): Promise<number> {
  await syncPending(deps);
  return deps.stores.progress
    .getState()
    .results.filter((r) => r.sync === 'pending' || r.sync === 'local').length;
}

/** D59, step 2: signs out and clears this phone's data; the app goes back to S01. */
export async function signOut(deps: AccountDeps): Promise<void> {
  // R40, D79: while the session still works, so this phone stops getting challenge notifications.
  const left = await forgetPushToken({ backend: deps.backend, account: deps.stores.account });
  await deps.backend.signOut();
  clearPhone(deps);
  // Offline: the next account on this phone forgets it (D79).
  deps.stores.account.getState().rememberPushToForget(left);
  await signOutNativeSafely(deps);
}

/**
 * D63: the account ended on this phone without a sign-out (deleted elsewhere, or its session
 * revoked). Like sign-out, but its unsent lessons stay, marked as its own: only it can send them.
 */
export async function endAccountHere(deps: AccountDeps): Promise<void> {
  const { account, progress, settings, server } = deps.stores;
  const userId = account.getState().userId;
  const pushToken = account.getState().pushToken;
  deps.sync.reset();
  account.getState().resetAll();
  // D79: the session is gone, so the next account on this phone forgets the token.
  account.getState().rememberPushToForget(pushToken);
  server.getState().resetAll();
  if (userId === null) progress.getState().resetAll();
  else progress.getState().endAccount(userId);
  settings.getState().resetAll();
  await signOutNativeSafely(deps);
}

/** D63: unsent lessons kept from other accounts; after sign-in the app offers to delete them. */
export function unsavedFromOtherAccounts(deps: AccountDeps): number {
  const userId = deps.stores.account.getState().userId;
  if (userId === null) return 0;
  return fromOtherAccounts(deps.stores.progress.getState().results, userId).length;
}

/** D63: "Delete them?" answered yes. */
export function deleteOtherAccountsLessons(deps: AccountDeps): void {
  const userId = deps.stores.account.getState().userId;
  if (userId !== null) deps.stores.progress.getState().deleteFromOtherAccounts(userId);
}

/** The native Apple or Google sign-out; it never stops the phone from being cleared. */
async function signOutNativeSafely(deps: AccountDeps): Promise<void> {
  try {
    await deps.signOutNative();
  } catch {
    log.warn('Native sign-out failed');
  }
}

/** Clears this phone after sign-out or deletion. */
function clearPhone(deps: AccountDeps): void {
  const { account, progress, settings, server } = deps.stores;
  deps.sync.reset();
  // The account first, so clearing the settings sends no profile change (D1).
  account.getState().resetAll();
  server.getState().resetAll();
  progress.getState().resetAll();
  settings.getState().resetAll();
}

/**
 * R28: deletes the account on the server (every row goes with it), then signs out and clears this
 * phone; the app goes back to S01. If the server can't be reached or refuses, nothing changes here.
 * A refused token is refreshed once. If the session is gone, nothing here can tell whether the
 * account still exists (a revoked session) or was deleted (a lost reply), so it never counts as
 * deleted: the person is asked to sign in again; at the next start D63 clears the phone anyway.
 */
export async function deleteAccount(deps: AccountDeps): Promise<Result<true, ApiError>> {
  let deleted = await deps.backend.deleteAccount();
  if (!deleted.ok && deleted.error.kind === 'unauthorized') {
    const fresh = await deps.backend.refreshSession();
    if (!fresh.ok) return fresh;
    deleted = await deps.backend.deleteAccount();
  }
  if (!deleted.ok) return deleted;
  const userId = deps.stores.account.getState().userId;
  if (userId !== null) deps.stores.lamps.getState().forget(userId);
  // The user is gone on the server; ending the session here can only fail harmlessly.
  await deps.backend.signOut();
  clearPhone(deps);
  await signOutNativeSafely(deps);
  return deleted;
}
