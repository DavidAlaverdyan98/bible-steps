import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { accountDeps } from '@/features/account/appAccount';
import { ProfileEditScreen } from '@/features/profile/ProfileEditScreen';
import { refreshProfile } from '@/features/profile/refreshProfile';
import { saveProfile } from '@/features/profile/saveProfile';
import { useAccount } from '@/state/account';

/** S18: edit username and preset avatar (R26, R37, D19, D74). */
export default function EditProfileRoute() {
  const { t } = useTranslation();
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);
  const usernameReset = useAccount((s) => s.usernameReset);

  // D80: a rename by David shows the next time Profile opens.
  useEffect(() => {
    const deps = signedIn ? accountDeps() : null;
    if (deps) void refreshProfile(deps.backend, useAccount);
  }, [signedIn]);

  if (!signedIn) return <Redirect href="/" />;

  return (
    <ProfileEditScreen
      // A new name from the server (a rename) starts the form again with it.
      key={username ?? ''}
      firstTime={username === null}
      initialUsername={username}
      initialAvatarId={avatarId}
      notice={usernameReset ? t('profile.renamedNotice') : undefined}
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
