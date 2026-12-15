import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { DEFAULT_AVATAR_ID, type AvatarId } from '@/domain/avatars.ts';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { ProfileEditScreen } from './ProfileEditScreen';
import type { ProfileSaveResult } from './saveProfile';

export type FriendsGateProps = {
  signedIn: boolean;
  username: string | null;
  avatarId: AvatarId | null;
  onRefreshProfile?: () => Promise<void>;
  onSignUp: () => void;
  onSaveProfile: (values: { username: string; avatarId: AvatarId }) => Promise<ProfileSaveResult>;
  onEditProfile: () => void;
};

/**
 * Task 4.1 entry on the Friends tab: asks for username & avatar (S18) the first time a signed-in
 * user opens Friends. Once saved, shows a calm profile-ready screen until Task 4.4 builds S19.
 */
export function FriendsGateScreen({
  signedIn,
  username,
  avatarId,
  onRefreshProfile,
  onSignUp,
  onSaveProfile,
  onEditProfile,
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

  const shownAvatar = avatarId ?? DEFAULT_AVATAR_ID;

  return (
    <Screen scroll>
      <Text variant="title">{t('friends.title')}</Text>
      <Card>
        <View style={styles.profileRow}>
          <Avatar
            id={shownAvatar}
            size="m"
            accessibilityLabel={t(`profile.avatars.${shownAvatar}`)}
          />
          <View style={styles.profileText}>
            <Text variant="heading">@{username}</Text>
            <Text variant="caption" color="textMuted">
              {t('friends.profileReady')}
            </Text>
          </View>
        </View>
        <Button
          label={t('profile.editAction')}
          variant="secondary"
          onPress={onEditProfile}
          fullWidth
        />
      </Card>
      <EmptyState mood="idle" line={t('friends.comingSoon')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  profileText: { flex: 1, gap: spacing.xs / 2 },
});
