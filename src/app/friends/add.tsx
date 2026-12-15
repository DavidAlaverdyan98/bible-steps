import { Redirect, router } from 'expo-router';

import { INVITE_DOMAIN } from '@/config/inviteDomain';
import { appInviteDeps } from '@/features/friends/appFriends';
import { AddFriendScreen } from '@/features/friends/AddFriendScreen';
import { useAccount } from '@/state/account';

/** S20 Add friend (R34, D20). */
export default function AddFriendRoute() {
  const userId = useAccount((s) => (s.consent === 'none' ? s.userId : null));
  const deps = userId ? appInviteDeps(userId) : null;
  if (!deps) return <Redirect href="/friends" />;
  return <AddFriendScreen deps={deps} domain={INVITE_DOMAIN} onBack={() => router.back()} />;
}
