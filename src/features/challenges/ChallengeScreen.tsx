import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';

import type { ChallengeSummary } from '@/api/challengesApi';
import type { Friend } from '@/api/friendsApi';
import { challengeProgress, timeLeft } from '@/domain/challenge.ts';
import { CHALLENGE_MAX_MEMBERS } from '@/domain/config.ts';
import type { Lang } from '@/domain/types.ts';
import { toLang } from '@/domain/languages.ts';
import type { FriendsDeps } from '@/features/friends/friendsFlow';
import { PersonRow } from '@/features/friends/PersonRow';
import { formatTime } from '@/i18n/format';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { Hero } from '@/ui/hero/Hero';
import { IconButton } from '@/ui/IconButton';
import { ProgressBar } from '@/ui/ProgressBar';
import { Screen } from '@/ui/Screen';
import { HeroSheet } from '@/ui/HeroSheet';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { ChallengeMembers } from './ChallengeMembers';
import {
  inviteToChallenge,
  joinChallenge,
  leaveChallenge,
  type ChallengesDeps,
  type ChallengesError,
} from './challengesFlow';

export type ChallengeScreenProps = {
  /** With the phone's preview already added (R29); null: gone or never ours. */
  challenge: ChallengeSummary | null;
  now: string;
  deps: ChallengesDeps;
  friendsDeps: FriendsDeps | null;
  /** The user's friends, for "Invite a friend". */
  friends: Friend[];
  onBack: () => void;
  /** After leaving or declining. */
  onGone: () => void;
  /** After a block: reload the challenges. */
  onReload: () => void;
  /** No challenge yet: its list is loading (opened from a notification, audit issue 15). */
  loading?: boolean | undefined;
  /** No challenge: the list couldn't be loaded. */
  loadError?: ChallengesError | null | undefined;
  /** Loads the list again after loadError. */
  onRetry?: (() => void) | undefined;
};

const pad = (n: number) => String(n).padStart(2, '0');

/** "3 days left", "Ends today at 18:40" (in this phone's time), or "The week is over" (D78). */
export function useTimeLeftText(): (c: ChallengeSummary, now: string) => string {
  const { t, i18n } = useTranslation();
  const lang: Lang = toLang(i18n.language);
  return (c, now) => {
    const left = timeLeft(c, now);
    if (left.kind === 'ended') return t('challenges.ended');
    if (left.kind === 'days') return t('challenges.daysLeft', { count: left.days });
    const end = new Date(left.endsAt);
    return t('challenges.endsToday', {
      time: formatTime(`${pad(end.getHours())}:${pad(end.getMinutes())}`, lang),
    });
  };
}

/** S23 Challenge (R38–R40, D21, D78): the shared bar, each person's number, no ranking. */
export function ChallengeScreen(props: ChallengeScreenProps) {
  const { challenge, now, deps, friendsDeps, friends, onBack, onGone, onReload } = props;
  const { loading = false, loadError = null, onRetry } = props;
  const { t } = useTranslation();
  const timeLeftText = useTimeLeftText();
  const [open, setOpen] = useState<'leave' | 'decline' | 'invite' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ChallengesError | null>(null);

  if (!challenge) {
    return (
      <Screen scroll>
        <IconButton icon="arrow-back" label={t('challenges.back')} onPress={onBack} />
        {loading ? (
          <EmptyState line={t('common.loading')} />
        ) : loadError ? (
          <EmptyState
            line={`${t('challenges.loadFailed')} ${t(`challenges.errors.${loadError}`)}`}
            mood="oops"
            {...(onRetry && { action: { label: t('challenges.retry'), onPress: onRetry } })}
          />
        ) : (
          <EmptyState line={t('challenges.notFound')} />
        )}
      </Screen>
    );
  }

  const c = challenge;
  const ended = timeLeft(c, now).kind === 'ended';
  const progress = challengeProgress(c.target, [c.total]);
  const invited = c.myStatus === 'invited';
  const joinedNames = c.members.filter((m) => m.status === 'joined' && !m.isMe);
  const unavailable = new Set([...c.members.map((m) => m.userId), ...c.leftUserIds]);
  const invitable = friends.filter((f) => !unavailable.has(f.userId));
  const canInvite =
    c.createdByMe && !invited && !ended && c.seats !== null && c.seats < CHALLENGE_MAX_MEMBERS;
  const startedBy = c.createdByMe
    ? t('challenges.startedByYou')
    : c.creator?.username
      ? t('challenges.startedBy', { username: c.creator.username })
      : null;

  const act = async (key: string, run: () => Promise<{ ok: boolean; error?: ChallengesError }>) => {
    setBusy(key);
    setError(null);
    const reply = await run();
    setBusy(null);
    if (!reply.ok) setError(reply.error ?? 'failed');
    return reply.ok;
  };
  const failure = error ? (
    <Text color="errorText" accessibilityLiveRegion="polite">
      {t(`challenges.errors.${error}`)}
    </Text>
  ) : null;
  const leave = async () => {
    if (await act('leave', () => leaveChallenge(deps, c.id))) {
      setOpen(null);
      onGone();
    }
  };

  return (
    <Screen scroll>
      <IconButton icon="arrow-back" label={t('challenges.back')} onPress={onBack} />
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header">
            {t('challenges.target', { count: c.target })}
          </Text>
          <Text color="textMuted">
            {[timeLeftText(c, now), startedBy].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Hero mood={progress.reached ? 'cheer' : 'happy'} size="s" />
      </View>

      <Card>
        <View style={styles.card}>
          <Text
            variant="title"
            align="center"
            accessibilityLabel={t('challenges.progressLabel', {
              total: progress.total,
              target: c.target,
            })}
          >
            {t('challenges.progress', { total: progress.total, target: c.target })}
          </Text>
          <ProgressBar done={Math.min(progress.total, c.target)} total={c.target} />
          <Text variant="caption" color="textMuted" align="center">
            {t('challenges.counts')}
          </Text>
        </View>
      </Card>

      {ended ? (
        <Text accessibilityLiveRegion="polite">
          {t(progress.reached ? 'challenges.endReached' : 'challenges.endNotReached', {
            count: progress.total,
          })}
        </Text>
      ) : progress.reached ? (
        <Text color="successText">{t('challenges.reached')}</Text>
      ) : null}

      {invited ? (
        <View style={styles.section}>
          <Text variant="label">
            {c.creator?.username
              ? t('challenges.invitation', { username: c.creator.username })
              : t('challenges.invitationSomeone')}
          </Text>
          {joinedNames.length > 0 ? (
            <Text color="textMuted">
              {t('challenges.alreadyIn', {
                names: joinedNames.map((m) => m.username ?? '—').join(', '),
              })}
            </Text>
          ) : null}
          <Button
            label={t('challenges.join')}
            loading={busy === 'join'}
            disabled={busy !== null}
            onPress={() => void act('join', () => joinChallenge(deps, c.id))}
            fullWidth
          />
          <Button
            label={t('challenges.decline')}
            variant="ghost"
            disabled={busy !== null}
            onPress={() => {
              setError(null);
              setOpen('decline');
            }}
            fullWidth
          />
        </View>
      ) : null}

      {!open && failure}

      <ChallengeMembers members={c.members} friendsDeps={friendsDeps} onBlocked={onReload} />

      {canInvite ? (
        <Button
          label={t('challenges.invite')}
          variant="secondary"
          icon="person-add"
          onPress={() => {
            setError(null);
            setOpen('invite');
          }}
          fullWidth
        />
      ) : null}
      {!invited ? (
        <Button
          label={t('challenges.leave')}
          variant="ghost"
          onPress={() => {
            setError(null);
            setOpen('leave');
          }}
          fullWidth
        />
      ) : null}

      <HeroSheet
        visible={open === 'leave' || open === 'decline'}
        variant="warning"
        title={t(open === 'decline' ? 'challenges.declineTitle' : 'challenges.leaveTitle')}
        line={t(open === 'decline' ? 'challenges.declineBody' : 'challenges.leaveBody')}
        onRequestClose={busy ? undefined : () => setOpen(null)}
        primary={{
          label: t('common.cancel'),
          onPress: () => setOpen(null),
          disabled: busy !== null,
        }}
        secondary={{
          label: t(open === 'decline' ? 'challenges.decline' : 'challenges.leave'),
          loading: busy === 'leave',
          onPress: () => void leave(),
        }}
      >
        {failure}
      </HeroSheet>
      <HeroSheet
        visible={open === 'invite'}
        onRequestClose={busy ? undefined : () => setOpen(null)}
        title={t('challenges.inviteTitle')}
        line={t('challenges.inviteLine')}
        primary={{
          label: t('common.cancel'),
          onPress: () => setOpen(null),
          disabled: busy !== null,
        }}
        renderList={(header) => (
          <FlatList
            style={styles.list}
            contentContainerStyle={styles.sheet}
            data={invitable}
            keyExtractor={(f) => f.userId}
            ListHeaderComponent={
              <>
                {header}
                {failure}
              </>
            }
            ListEmptyComponent={<Text>{t('challenges.inviteNone')}</Text>}
            renderItem={({ item: f }) => (
              <PersonRow
                stackActions
                username={f.username}
                avatarId={f.avatarId}
                trailing={
                  <Button
                    label={t('challenges.inviteAction')}
                    spokenLabel={t('challenges.inviteLabel', { username: f.username })}
                    variant="secondary"
                    loading={busy === f.userId}
                    disabled={busy !== null}
                    onPress={() =>
                      void act(f.userId, () => inviteToChallenge(deps, c.id, f.userId)).then(
                        (done) => done && setOpen(null),
                      )
                    }
                  />
                }
              />
            )}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  flex: { flex: 1, gap: spacing.xs },
  card: { gap: spacing.s, padding: spacing.l },
  section: { gap: spacing.s },
  list: { flexGrow: 0, flexShrink: 1 },
  sheet: { gap: spacing.m },
});
