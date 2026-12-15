import { deviceKeyValue } from '@/data/storage';
import { accountDeps, friendsApi } from '@/features/account/appAccount';
import { useChallenges } from '@/features/challenges/challengesFlow';
import { now } from '@/lib/clock';
import { useAccount } from '@/state/account';

import { forgetInvite, useFriends, type FriendsDeps, type InviteDeps } from './friendsFlow';

/* The real friends dependencies: the Supabase friends API on the app's session. */

let deps: FriendsDeps | null | undefined;

/** One stable object (screens use it in effects); null when this build has no accounts. */
export function appFriendsDeps(): FriendsDeps | null {
  if (deps === undefined) {
    const account = accountDeps();
    const api = friendsApi();
    deps = account && api ? { api, refresh: () => account.backend.refreshSession() } : null;
  }
  return deps;
}

export function appInviteDeps(userId: string): InviteDeps | null {
  const base = appFriendsDeps();
  return base ? { ...base, kv: deviceKeyValue, userId, now } : null;
}

/**
 * Another account, or none: forget the friends list, the challenges and the saved invite, so
 * nothing about one account's friends is shown to the next (D59, D78). Returns the function that
 * stops following.
 */
export function followAccountForFriends(): () => void {
  return useAccount.subscribe((state, before) => {
    if (state.userId === before.userId) return;
    useFriends.getState().clear();
    useChallenges.getState().clear();
    if (state.userId === null) void forgetInvite(deviceKeyValue);
  });
}
