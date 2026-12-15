import { Redirect, router } from 'expo-router';

import { accountDeps } from '@/features/account/appAccount';
import { ProfileEditScreen } from '@/features/profile/ProfileEditScreen';
import { saveProfile } from '@/features/profile/saveProfile';
import { useAccount } from '@/state/account';

/** S18: edit username and preset avatar (R26, R37, D19, D74). */
export default function EditProfileRoute() {
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);

  if (!signedIn) return <Redirect href="/" />;

  return (
    <ProfileEditScreen
      initialUsername={username}
      initialAvatarId={avatarId}
      onBack={() => router.back()}
      onSave={async (values) => {
        const deps = accountDeps();
        if (!deps) return { ok: false, error: 'offline' };
        return saveProfile(deps.backend, useAccount, values);
      }}
      onSaved={() => router.back()}
    />
  );
}
