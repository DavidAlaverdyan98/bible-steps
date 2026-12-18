import { TERMS_VERSION } from '@/domain/config.ts';
import { consentNeeded } from '@/domain/consent.ts';

import { pushCourses } from '../courses/courseFlow';
import { endAccountHere, pushProfile, syncPending, type AccountDeps } from './accountFlow';

/**
 * At app start, for a signed-in phone: a session that is gone (none saved, or refused by the
 * server, e.g. the account was deleted on another phone) ends the account here as sign-out does,
 * but keeps its unsent lessons as its own (D63).
 * Offline, the next sync trigger retries this check. New terms ask again (D57); otherwise waiting
 * profile changes and results are sent.
 */
const checks = new WeakMap<AccountDeps, Promise<void>>();

export function checkAccountAtStart(deps: AccountDeps): Promise<void> {
  const running = checks.get(deps);
  if (running) return running;
  const check = verifyAccount(deps).finally(() => checks.delete(deps));
  checks.set(deps, check);
  return check;
}

async function verifyAccount(deps: AccountDeps): Promise<void> {
  const { account } = deps.stores;
  const id = account.getState().userId;
  if (id === null) return;
  account.setState({ checked: false });
  const current = await deps.backend.currentUser();
  // Offline: keep everything as it is until the next start.
  if (!current.ok || account.getState().userId !== id) return;
  const user = current.value;
  if (user === null) {
    // D58: a lost deletion reply must not attach a pre-sign-up lesson to a vanished identity.
    if (account.getState().consent === 'first') {
      account.getState().resetAll();
      return;
    }
    // D63: its numbers, judged lessons and native sign-in go (R28); unsent lessons stay, marked as
    // its own, in case the same user signs in again.
    await endAccountHere(deps);
    return;
  }
  if (user.userId !== id) return;
  const profile = await deps.backend.readProfile();
  if (!profile.ok || account.getState().userId !== id || account.getState().checked) return;
  const need = consentNeeded(profile.value, TERMS_VERSION);
  account.getState().signedIn(user.userId, user.email, need);
  account.getState().setProfile(profile.value);
  if (need !== 'none') return;
  await syncAccount(deps);
}

/** Flushes queued profile and course changes, then syncs pending results and official state. */
export async function syncAccount(deps: AccountDeps): Promise<void> {
  const account = deps.stores.account.getState();
  if (!account.userId) return;
  if (!account.checked) return checkAccountAtStart(deps);
  if (account.consent !== 'none') return;
  await pushProfile(deps);
  await pushCourses(deps);
  await syncPending(deps);
}

/**
 * D1: a goal or language changed on this phone (Me or onboarding) is queued and sent. Returns the
 * unsubscribe function.
 */
export function followProfileChanges(deps: AccountDeps): () => void {
  const { account, settings } = deps.stores;
  return settings.subscribe((now, before) => {
    if (account.getState().consent !== 'none') return;
    const goalChanged = now.dailyGoal !== before.dailyGoal;
    const langChanged = now.uiLanguage !== before.uiLanguage && now.uiLanguage !== null;
    if (!goalChanged && !langChanged) return;
    account.getState().queueProfile({
      ...(goalChanged && { dailyGoal: now.dailyGoal }),
      ...(langChanged && now.uiLanguage !== null && { uiLanguage: now.uiLanguage }),
    });
    void pushProfile(deps);
  });
}
