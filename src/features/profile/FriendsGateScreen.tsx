import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { AvatarId } from '@/domain/avatars.ts';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { ProfileEditScreen } from './ProfileEditScreen';
import type { ProfileSaveResult } from './saveProfile';

export type FriendsGateProps = {
  signedIn: boolean;
  username: string | null;
  avatarId: AvatarId | null;
  onRefreshProfile?: () => Promise<void>;
  onSignUp: () => void;
  onSaveProfile: (values: { username: string; avatarId: AvatarId }) => Promise<ProfileSaveResult>;
  /** What to show once the user has a username: S19 (Task 4.4). */
  children: ReactNode;
};

/**
 * The way into Friends (Task 4.1): signed out, an invitation to sign in; signed in without a
 * username, S18 the first time; then the Friends screen itself.
 */
export function FriendsGateScreen({
  signedIn,
  username,
  avatarId,
  onRefreshProfile,
  onSignUp,
  onSaveProfile,
  children,
}: FriendsGateProps) {
  const { t } = useTranslation();
  const checkedRef = useRef(false);

  // If signed in with no cached username yet, check the server once in case set on another phone.
  useEffect(() => {
    if (!signedIn || username !== null || checkedRef.current || !onRefreshProfile) return;
    checkedRef.current = true;
    void onRefreshProfile();
  }, [signedIn, username, onRefreshProfile]);

  if (!signedIn) {
    return (
      <Screen scroll>
        <Text variant="title">{t('friends.title')}</Text>
        <EmptyState
          mood="wave"
          line={t('friends.signInPrompt')}
          action={{ label: t('friends.signInAction'), onPress: onSignUp }}
        />
      </Screen>
    );
  }

  if (username === null) {
    return (
      <ProfileEditScreen
        initialUsername={null}
        initialAvatarId={avatarId}
        firstTime
        onSave={onSaveProfile}
      />
    );
  }

  return children;
}
