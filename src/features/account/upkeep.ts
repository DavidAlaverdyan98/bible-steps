import { TERMS_VERSION } from '@/domain/config.ts';
import { consentNeeded } from '@/domain/consent.ts';

import { clearPhone, pushProfile, syncPending, type AccountDeps } from './accountFlow';

/**
 * At app start, for a signed-in phone: a session that is gone (none saved, or refused by the
 * server, e.g. the account was deleted on another phone) clears this phone as sign-out does (D63).
 * Offline, nothing changes until the next start. New terms ask again (D57); otherwise waiting
 * profile changes and results are sent.
 */
export async function checkAccountAtStart(deps: AccountDeps): Promise<void> {
  const { account } = deps.stores;
  if (account.getState().userId === null) return;
  const current = await deps.backend.currentUser();
  // Offline: keep everything as it is until the next start.
  if (!current.ok) return;
  const user = current.value;
  if (user === null) {
    // D63: nothing of an account that is gone stays here (R28): its numbers, its judged lessons
    // (a new account would never receive them) and the native sign-in.
    await deps.signOutNative();
    clearPhone(deps);
    return;
  }
  const profile = await deps.backend.readProfile();
  if (!profile.ok) return;
  const need = consentNeeded(profile.value, TERMS_VERSION);
  account.getState().signedIn(user.userId, user.email, need);
  if (need !== 'none') return;
  await pushProfile(deps);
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
