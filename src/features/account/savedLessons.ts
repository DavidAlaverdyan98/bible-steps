import type { SyncOutcome } from '@/data/sync';
import { visibleTo } from '@/domain/ownership.ts';
import { savedLessonsNoteNeeded } from '@/domain/signUpOffer.ts';

import type { AccountDeps } from './accountFlow';

/* D104: signing in to an existing account with lessons saved on this phone. Those older than 48
   hours unlock but add no past streak days (R31), so Home says so once before they are sent. */

/** Called before the account can sync: holds every result until Home's note is read. */
export function noteSavedLessons(deps: AccountDeps, userId: string): void {
  const results = visibleTo(deps.stores.progress.getState().results, userId);
  const now = deps.now().toISOString();
  if (savedLessonsNoteNeeded({ existingAccount: true, results, now })) {
    deps.stores.account.getState().setSavedLessonsNote(true);
  }
}

/** OK on Home's note: the saved lessons go now. */
export function sendSavedLessons(deps: AccountDeps): Promise<SyncOutcome> {
  deps.stores.account.getState().setSavedLessonsNote(false);
  return deps.sync.syncNow();
}
