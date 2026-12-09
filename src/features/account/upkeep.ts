import { TERMS_VERSION } from '@/domain/config.ts';
import { consentNeeded } from '@/domain/consent.ts';

import { pushProfile, syncPending, type AccountDeps } from './accountFlow';

/**
 * At app start, for a signed-in phone: a session that is gone (none saved, or refused by the
 * server) signs this phone out and drops the account's official snapshot (its own lessons stay).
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
    // Signed out here (or the account was deleted elsewhere, R28): drop the account and its
    // official numbers; the lessons made on this phone stay.
    deps.sync.reset();
    account.getState().resetAll();
    deps.stores.server.getState().resetAll();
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
