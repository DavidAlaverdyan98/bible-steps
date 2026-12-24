import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Friend } from '@/api/friendsApi';
import { DEFAULT_AVATAR_ID } from '@/domain/avatars.ts';
import { useSupportEnabled } from '@/features/support/useSupport';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { HeroSheet } from '@/ui/HeroSheet';
import { StreakChip } from '@/ui/StreakChip';
import { SupporterBadge } from '@/ui/SupporterBadge';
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
  const supportOn = useSupportEnabled();
  const courseNames = useCourseNames();
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FriendsError | null>(null);
  const [reported, setReported] = useState(false);

  if (!friend) {
    return (
      <Screen scroll>
        <IconButton icon="arrow-back" label={t('friends.profile.back')} onPress={onBack} />
        <EmptyState line={t('friends.profile.notFound')} />
      </Screen>
    );
  }

  const name = friend.username;
  // D92: the badge only when the server says so, and only with support on.
  const badge = supportOn && friend.supporter;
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
        <View style={styles.name}>
          <Text variant="title">{name}</Text>
          {badge ? <SupporterBadge /> : null}
        </View>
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

      <HeroSheet
        visible={open === 'remove'}
        variant="danger"
        onRequestClose={busy ? undefined : close}
        title={t('friends.profile.removeTitle', { username: name })}
        line={t('friends.profile.removeBody')}
        primary={{ label: t('common.cancel'), onPress: close, disabled: busy }}
        secondary={{
          label: t('friends.profile.remove'),
          destructive: true,
          loading: busy,
          onPress: () => void remove(),
        }}
      >
        {error ? (
          <Text color="errorText" accessibilityLiveRegion="polite">
            {t(`friends.errors.${error}`)}
          </Text>
        ) : null}
      </HeroSheet>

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
  name: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  section: { gap: spacing.s },
});
