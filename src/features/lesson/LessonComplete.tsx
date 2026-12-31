import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { SessionResult } from '@/domain/types.ts';
import type { MomentResult } from '@/lib/moments';
import {
  useNotCounted,
  useSaveState,
  useStreak,
  useTodayGoal,
  useTodayMinutes,
} from '@/state/selectors';
import { Badge } from '@/ui/Badge';
import { Card } from '@/ui/Card';
import { Confetti } from '@/ui/Confetti';
import { CountUp } from '@/ui/CountUp';
import { HeroSheet } from '@/ui/HeroSheet';
import { ProgressRing } from '@/ui/ProgressRing';
import { StreakChip } from '@/ui/StreakChip';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { courseColorId, sizes, spacing } from '@/ui/tokens';

import { LocalSaveWarning } from './LocalSaveWarning';
import { ReminderOffer } from '../reminders/ReminderOffer';

const SAVE_TEXT = {
  saved: 'lesson.saved',
  saving: 'lesson.saving',
  later: 'lesson.saveLater',
  retry: 'lesson.saveRetry',
  onPhone: 'lesson.saveOnPhone',
} as const;

export type LessonCompleteProps = {
  result: SessionResult;
  moment: MomentResult;
  /** Today's minutes before this session, so the ring visibly fills (docs/design.md). */
  fromMinutes?: number;
  /** Streak before this session, so the streak number flips up when a day was added. */
  fromStreak?: number;
  reflection?: string;
  /** Practice: "4 items strengthened" (S15). */
  summary?: string;
  /** D95: the lesson played in test mode; nothing was saved or earned. */
  testMode?: boolean;
  onContinue: () => void;
};

/** S09: the minutes earned, today's ring, the streak and the reflection question (R8, R10). */
export function LessonComplete({
  result,
  moment,
  fromMinutes,
  fromStreak,
  reflection,
  summary,
  testMode = false,
  onContinue,
}: LessonCompleteProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const minutes = useTodayMinutes();
  const goal = useTodayGoal();
  const streak = useStreak();
  const save = useSaveState(result.clientResultId);
  const met = minutes >= goal;
  // R30, D11, D71: a result the server won't count shows no minutes earned, and a lesson finished
  // too quickly says so kindly. It is still finished: it unlocks the next lesson.
  const notCounted = useNotCounted(result.clientResultId);
  const counts = notCounted.length === 0 && !testMode;
  const tooQuick = result.kind === 'lesson' && notCounted.includes('too_fast');

  // S09: too quick says so in place of the subtitle; a counted lesson's line never repeats the
  // minutes, which "+3 minutes" already shows.
  const line = tooQuick
    ? t('lesson.tooQuick')
    : counts && moment.line
      ? t(moment.line.key, moment.line.values ?? {})
      : undefined;

  return (
    <>
      <HeroSheet
        screen
        visible
        centered
        variant="celebration"
        title={t(
          result.kind === 'practice' ? 'lesson.practiceCompleteTitle' : 'lesson.completeTitle',
        )}
        line={line}
        onRequestClose={onContinue}
        primary={{ label: t('common.continue'), onPress: onContinue }}
      >
        <LocalSaveWarning />
        {testMode || summary ? (
          <View style={styles.center}>
            {testMode ? (
              <>
                <Badge label={t('ui.badge.testMode')} tone="info" />
                <Text align="center">{t('lesson.testModeNothingSaved')}</Text>
              </>
            ) : null}
            {summary ? <Text align="center">{summary}</Text> : null}
          </View>
        ) : null}
        <View style={styles.today}>
          <ProgressRing minutes={minutes} goal={goal} fromMinutes={fromMinutes} />
          <View style={styles.status}>
            {counts ? (
              <CountUp
                to={result.estMinutes}
                format={(count) => t('lesson.plusMinutes', { count })}
                variant="heading"
                color="primaryText"
                align="center"
              />
            ) : null}
            <StreakChip days={streak.current} fromDays={fromStreak} />
            {met ? (
              <View style={styles.goalMet}>
                <Ionicons
                  name="checkmark-circle"
                  size={sizes.icon}
                  color={colors.successText}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
                <Text variant="label" color="successText">
                  {t('ui.goalMet')}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        {save ? (
          // D61: said quietly, on its own line; a screen reader hears the change.
          <Text variant="caption" color="textMuted" align="center" accessibilityLiveRegion="polite">
            {t(SAVE_TEXT[save])}
          </Text>
        ) : null}
        {reflection ? (
          <Card>
            <View style={styles.reflection}>
              <Text variant="label" color="textMuted">
                {t('lesson.thinkAbout')}
              </Text>
              <Text>{reflection}</Text>
            </View>
          </Card>
        ) : null}
      </HeroSheet>
      <Confetti burstKey={moment.confetti ? 1 : 0} courseId={courseColorId(result.courseId)} />
      {testMode ? null : <ReminderOffer result={result} />}
    </>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: spacing.m },
  // S09: the ring keeps its place; the right side takes the rest and centres its lines, whatever
  // their length, so the row never leaves an empty half.
  today: { flexDirection: 'row', alignItems: 'center', gap: spacing.l },
  status: { flex: 1, alignItems: 'center', gap: spacing.s },
  goalMet: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  reflection: { gap: spacing.s },
});
