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

  return (
    <>
      <HeroSheet
        screen
        visible
        variant="celebration"
        title={t(
          result.kind === 'practice' ? 'lesson.practiceCompleteTitle' : 'lesson.completeTitle',
        )}
        line={counts && moment.line ? t(moment.line.key, moment.line.values ?? {}) : undefined}
        onRequestClose={onContinue}
        primary={{ label: t('common.continue'), onPress: onContinue }}
      >
        <LocalSaveWarning />
        <View style={styles.center}>
          {testMode ? (
            <>
              <Badge label={t('ui.badge.testMode')} tone="info" />
              <Text align="center">{t('lesson.testModeNothingSaved')}</Text>
            </>
          ) : null}
          {counts ? (
            <CountUp
              to={result.estMinutes}
              format={(count) => t('lesson.plusMinutes', { count })}
              variant="display"
              color="primaryText"
              align="center"
            />
          ) : null}
          {tooQuick ? (
            <Text align="center" accessibilityLiveRegion="polite">
              {t('lesson.tooQuick')}
            </Text>
          ) : null}
          {summary ? (
            <Text variant="heading" align="center">
              {summary}
            </Text>
          ) : null}
        </View>
        <View style={styles.today}>
          <ProgressRing minutes={minutes} goal={goal} fromMinutes={fromMinutes} />
          <View style={styles.status}>
            {met ? (
              <View style={styles.goalMet}>
                <Ionicons
                  name="checkmark-circle"
                  size={sizes.icon}
                  color={colors.successText}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
                <Text variant="heading" color="successText">
                  {t('ui.goalMet')}
                </Text>
              </View>
            ) : null}
            <StreakChip days={streak.current} fromDays={fromStreak} />
            {save ? (
              // D61: said quietly; a screen reader hears the change.
              <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
                {t(SAVE_TEXT[save])}
              </Text>
            ) : null}
          </View>
        </View>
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
  today: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl, flexWrap: 'wrap' },
  status: { gap: spacing.s, flexShrink: 1 },
  goalMet: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  reflection: { gap: spacing.s },
});
