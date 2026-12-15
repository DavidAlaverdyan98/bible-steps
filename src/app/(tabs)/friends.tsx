import { router } from 'expo-router';
import { useCallback } from 'react';

import { accountDeps } from '@/features/account/appAccount';
import { FriendsGateScreen } from '@/features/profile/FriendsGateScreen';
import { saveProfile } from '@/features/profile/saveProfile';
import { useAccount } from '@/state/account';

/** Friends tab (S19): asks for username & avatar (S18) on first visit (Task 4.1). */
export default function FriendsTab() {
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);

  const onRefreshProfile = useCallback(async () => {
    const deps = accountDeps();
    if (!deps) return;
    const reply = await deps.backend.readProfile();
    if (reply.ok) useAccount.getState().setProfile(reply.value);
  }, []);

  return (
    <FriendsGateScreen
      signedIn={signedIn}
      username={username}
      avatarId={avatarId}
      onRefreshProfile={onRefreshProfile}
      onSignUp={() => router.push('/sign-up')}
      onSaveProfile={async (values) => {
        const deps = accountDeps();
        if (!deps) return { ok: false, error: 'offline' };
        return saveProfile(deps.backend, useAccount, values);
      }}
      onEditProfile={() => router.push('/profile/edit')}
    />
  );
}
