import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { FriendRequest, PersonAction } from '@/api/friendsApi';
import { getCourses } from '@/content/loader';
import type { Lang } from '@/domain/types.ts';
import { toLang } from '@/domain/languages.ts';
import { moments } from '@/lib/moments';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { Screen } from '@/ui/Screen';
import { StreakChip } from '@/ui/StreakChip';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, sizes, spacing } from '@/ui/tokens';

import { useFriends, withSession, type FriendsDeps, type FriendsError } from './friendsFlow';
import { PersonRow } from './PersonRow';

export type FriendsScreenProps = {
  deps: FriendsDeps;
  /** Reloads requests and friends (pull to refresh, Try again, after an answer). */
  onReload: () => Promise<void>;
  onAddFriend: () => void;
  onOpenFriend: (userId: string) => void;
  /** S19's Challenges section (Task 4.5), shown under the friends. */
  challenges?: ReactNode;
};

/** Course titles in the app's language, for a friend's active course IDs (R35). */
export function useCourseNames(): (ids: readonly string[]) => string[] {
  const { i18n } = useTranslation();
  const lang: Lang = toLang(i18n.language);
  const courses = getCourses();
  const titles = new Map((courses.ok ? courses.value : []).map((c) => [c.id, c.title[lang]]));
  return (ids) => ids.flatMap((id) => titles.get(id) ?? []);
}

/** S19 Friends (R34, R35): requests at the top, then friends with their streak and courses. */
export function FriendsScreen({
  deps,
  onReload,
  onAddFriend,
  onOpenFriend,
  challenges,
}: FriendsScreenProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { status, error, friends, requests } = useFriends();
  const { width, fontScale } = useWindowDimensions();
  const stack = width < sizes.contentMaxWidth || fontScale > 1;
  const courseNames = useCourseNames();
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<FriendsError | null>(null);

  const answer = async (request: FriendRequest, action: PersonAction) => {
    setBusy(request.userId);
    setActionError(null);
    const reply = await withSession(() => deps.api.act(action, request.userId), deps.refresh);
    if (!reply.ok) setActionError(reply.error);
    else if (action === 'accept_request') moments.friend();
    await onReload();
    setBusy(null);
  };

  const divider = { borderBottomWidth: borderWidth.thin, borderColor: colors.border };
  const firstLoad = status === 'loading' && friends.length === 0 && requests.length === 0;

  return (
    <Screen
      scroll
      refresh={{ refreshing: status === 'loading' && !firstLoad, onRefresh: () => void onReload() }}
    >
      <View style={stack ? styles.stacked : styles.header}>
        <Text variant="title" style={!stack && styles.flex}>
          {t('friends.title')}
        </Text>
        <Button
          fullWidth={stack}
          label={t('friends.addFriend')}
          onPress={onAddFriend}
          icon="person-add"
        />
      </View>

      {status === 'error' && error ? (
        <View style={styles.notice} accessibilityLiveRegion="polite">
          <Text color="errorText">
            {t('friends.loadFailed')} {t(`friends.errors.${error}`)}
          </Text>
          <Button label={t('friends.retry')} variant="secondary" onPress={() => void onReload()} />
        </View>
      ) : null}
      {actionError ? (
        <Text color="errorText" accessibilityLiveRegion="polite">
          {t(`friends.errors.${actionError}`)}
        </Text>
      ) : null}

      {firstLoad ? <Text color="textMuted">{t('common.loading')}</Text> : null}

      {requests.length > 0 ? (
        <View style={[styles.section, divider]}>
          <Text variant="caption" color="textMuted" accessibilityRole="header">
            {t('friends.requests')}
          </Text>
          {requests.map((r) => (
            <PersonRow
              key={r.userId}
              stackActions={stack}
              username={r.username}
              avatarId={r.avatarId}
              {...(r.direction === 'outgoing' && { subtitle: t('friends.asked') })}
              trailing={
                r.direction === 'incoming' ? (
                  <View style={stack ? styles.stacked : styles.buttons}>
                    <Button
                      fullWidth={stack}
                      label={t('friends.accept')}
                      spokenLabel={t('friends.acceptLabel', { username: r.username })}
                      variant="secondary"
                      disabled={busy !== null}
                      loading={busy === r.userId}
                      onPress={() => void answer(r, 'accept_request')}
                    />
                    <Button
                      fullWidth={stack}
                      label={t('friends.decline')}
                      spokenLabel={t('friends.declineLabel', { username: r.username })}
                      variant="ghost"
                      disabled={busy !== null}
                      onPress={() => void answer(r, 'decline_request')}
                    />
                  </View>
                ) : (
                  <Button
                    fullWidth={stack}
                    label={t('friends.cancelRequest')}
                    spokenLabel={t('friends.cancelLabel', { username: r.username })}
                    variant="ghost"
                    disabled={busy !== null}
                    loading={busy === r.userId}
                    onPress={() => void answer(r, 'cancel_request')}
                  />
                )
              }
            />
          ))}
        </View>
      ) : null}

      {friends.length > 0 ? (
        <View style={styles.section}>
          <Text variant="caption" color="textMuted" accessibilityRole="header">
            {t('friends.yourFriends')}
          </Text>
          {friends.map((f) => {
            const courses = courseNames(f.courseIds).join(' · ') || t('friends.noCourses');
            return (
              <PersonRow
                key={f.userId}
                username={f.username}
                avatarId={f.avatarId}
                supporter={f.supporter}
                subtitle={courses}
                trailing={<StreakChip days={f.streak} />}
                onPress={{
                  action: () => onOpenFriend(f.userId),
                  label: [f.username, t('friends.streak', { count: f.streak }), courses].join(', '),
                }}
              />
            );
          })}
        </View>
      ) : null}

      {challenges}

      {status === 'ready' && friends.length === 0 && requests.length === 0 ? (
        <EmptyState
          mood="wave"
          line={t('friends.empty')}
          action={{ label: t('friends.addFriend'), onPress: onAddFriend }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stacked: { gap: spacing.s },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  flex: { flex: 1 },
  section: { gap: spacing.xs, paddingBottom: spacing.m },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  notice: { gap: spacing.s },
});
