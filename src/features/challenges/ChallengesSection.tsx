import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { ChallengeSummary } from '@/api/challengesApi';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ProgressBar } from '@/ui/ProgressBar';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { useTimeLeftText } from './ChallengeScreen';

export type ChallengesSectionProps = {
  /** With the phone's preview already added (R29). */
  challenges: ChallengeSummary[];
  now: string;
  /** A challenge needs at least one friend to invite. */
  hasFriends: boolean;
  onOpen: (challengeId: string) => void;
  onNew: () => void;
};

/** S19's Challenges: invitations first, then the user's challenges, and "Start a challenge". */
export function ChallengesSection({
  challenges,
  now,
  hasFriends,
  onOpen,
  onNew,
}: ChallengesSectionProps) {
  const { t } = useTranslation();
  const timeLeftText = useTimeLeftText();
  const ordered = [
    ...challenges.filter((c) => c.myStatus === 'invited'),
    ...challenges.filter((c) => c.myStatus === 'joined'),
  ];
  if (!hasFriends && ordered.length === 0) return null;

  return (
    <View style={styles.section}>
      <Text variant="caption" color="textMuted" accessibilityRole="header">
        {t('challenges.section')}
      </Text>
      {ordered.map((c) => {
        const title = t('challenges.target', { count: c.target });
        const line =
          c.myStatus === 'invited'
            ? c.creator?.username
              ? t('challenges.invitation', { username: c.creator.username })
              : t('challenges.invitationSomeone')
            : [
                t('challenges.progress', { total: c.total, target: c.target }),
                timeLeftText(c, now),
              ].join(' · ');
        return (
          <Card
            key={c.id}
            onPress={() => onOpen(c.id)}
            accessibilityLabel={[title, line, t('challenges.open')].join(', ')}
          >
            <View style={styles.card}>
              <Text variant="label">{title}</Text>
              <Text variant="caption" color="textMuted">
                {line}
              </Text>
              {c.myStatus === 'joined' ? (
                <ProgressBar done={Math.min(c.total, c.target)} total={c.target} />
              ) : null}
            </View>
          </Card>
        );
      })}
      {ordered.length === 0 ? <Text color="textMuted">{t('challenges.sectionEmpty')}</Text> : null}
      {hasFriends ? (
        <Button label={t('challenges.start')} variant="secondary" icon="flag" onPress={onNew} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.s, paddingBottom: spacing.m },
  card: { gap: spacing.xs, padding: spacing.m },
});
