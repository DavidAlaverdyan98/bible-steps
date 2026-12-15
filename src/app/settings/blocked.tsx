import { Redirect, router } from 'expo-router';

import { appFriendsDeps } from '@/features/friends/appFriends';
import { BlockedUsersScreen } from '@/features/friends/BlockedUsersScreen';
import { useAccount } from '@/state/account';

/** Me → Blocked users (R36). */
export default function BlockedUsersRoute() {
  const signedIn = useAccount((s) => s.consent === 'none');
  const deps = appFriendsDeps();
  if (!signedIn || !deps) return <Redirect href="/me" />;
  return <BlockedUsersScreen deps={deps} onBack={() => router.back()} />;
}
