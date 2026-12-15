import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type HostInstance } from 'react-native';

import type { Friend } from '@/api/friendsApi';
import { DEFAULT_AVATAR_ID } from '@/domain/avatars.ts';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { StreakChip } from '@/ui/StreakChip';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { withSession, type FriendsDeps, type FriendsError } from './friendsFlow';
import { useCourseNames } from './FriendsScreen';
import { BlockSheet, ReportSheet } from './SafetySheets';

export type FriendProfileScreenProps = {
  /** null: no longer a friend (removed elsewhere, or a stale link). */
  friend: Friend | null;
  deps: FriendsDeps;
  onBack: () => void;
  /** After remove or block: back to the list, which reloads. */
  onGone: () => void;
};

type Open = 'remove' | 'block' | 'report' | null;

/** S21 Friend profile (R35, R36): what a friend shares, and Remove, Block, Report. No messages. */
export function FriendProfileScreen({ friend, deps, onBack, onGone }: FriendProfileScreenProps) {
  const { t } = useTranslation();
  const courseNames = useCourseNames();
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FriendsError | null>(null);
  const [reported, setReported] = useState(false);
  const cancelRef = useRef<HostInstance>(null);

  if (!friend) {
    return (
      <Screen scroll>
        <IconButton icon="arrow-back" label={t('friends.profile.back')} onPress={onBack} />
        <EmptyState line={t('friends.profile.notFound')} />
      </Screen>
    );
  }

  const name = friend.username;
  const courses = courseNames(friend.courseIds);
  const avatar = friend.avatarId ?? DEFAULT_AVATAR_ID;

  const close = () => {
    if (busy) return;
    setOpen(null);
    setError(null);
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    const reply = await withSession(
      () => deps.api.act('remove_friend', friend.userId),
      deps.refresh,
    );
    setBusy(false);
    if (!reply.ok) return setError(reply.error);
    setOpen(null);
    onGone();
  };

  return (
    <Screen scroll>
      <IconButton icon="arrow-back" label={t('friends.profile.back')} onPress={onBack} />
      <View style={styles.top}>
        <Avatar id={avatar} size="l" accessibilityLabel={t(`profile.avatars.${avatar}`)} />
        <Text variant="title">{name}</Text>
        <StreakChip days={friend.streak} />
      </View>

      <View style={styles.section}>
        <Text variant="label" accessibilityRole="header">
          {t('friends.profile.courses')}
        </Text>
        <Text color="textMuted">
          {courses.length > 0 ? courses.join(' · ') : t('friends.noCourses')}
        </Text>
      </View>

      {reported ? (
        <Text color="successText" accessibilityLiveRegion="polite">
          {t('friends.profile.reported')}
        </Text>
      ) : null}

      <View style={styles.section}>
        <Button
          label={t('friends.profile.remove')}
          variant="secondary"
          onPress={() => setOpen('remove')}
          fullWidth
        />
        <Button
          label={t('friends.profile.block')}
          variant="secondary"
          onPress={() => setOpen('block')}
          fullWidth
        />
        <Button
          label={t('friends.profile.report')}
          variant="ghost"
          onPress={() => setOpen('report')}
          fullWidth
        />
      </View>

      <Sheet visible={open === 'remove'} onRequestClose={close} focusRef={cancelRef}>
        <View style={styles.sheet}>
          <Text variant="heading" accessibilityRole="header">
            {t('friends.profile.removeTitle', { username: name })}
          </Text>
          <Text>{t('friends.profile.removeBody')}</Text>
          {error ? (
            <Text color="errorText" accessibilityLiveRegion="polite">
              {t(`friends.errors.${error}`)}
            </Text>
          ) : null}
          <Button
            label={t('friends.profile.remove')}
            variant="danger"
            loading={busy}
            onPress={() => void remove()}
            fullWidth
          />
          <Button
            ref={cancelRef}
            label={t('common.cancel')}
            variant="ghost"
            onPress={close}
            fullWidth
          />
        </View>
      </Sheet>

      <BlockSheet
        visible={open === 'block'}
        person={{ userId: friend.userId, username: name }}
        deps={deps}
        onClose={() => setOpen(null)}
        onDone={() => {
          setOpen(null);
          onGone();
        }}
      />
      <ReportSheet
        visible={open === 'report'}
        person={{ userId: friend.userId, username: name }}
        deps={deps}
        onClose={() => setOpen(null)}
        onDone={() => {
          setOpen(null);
          setReported(true);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', gap: spacing.s },
  section: { gap: spacing.s },
  sheet: { gap: spacing.m },
});
