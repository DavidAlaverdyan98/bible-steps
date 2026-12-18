import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View, type HostInstance } from 'react-native';

import { Button } from '@/ui/Button';
import { Hero } from '@/ui/hero/Hero';
import { PopIn } from '@/ui/PopIn';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

import type { Checked } from './useLessonPlayer';

export type FeedbackSheetProps = {
  checked: Checked | null;
  /** The right option's text, shown after a wrong answer. */
  rightAnswer: string;
  onContinue: () => void;
};

/** D38: the banner after this many right answers in a row. */
const IN_A_ROW = 3;

/** S08: right or wrong, the right answer and why, and whether it comes back (R16, D26). */
export function FeedbackSheet({ checked, rightAnswer, onContinue }: FeedbackSheetProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const continueRef = useRef<HostInstance>(null);
  const feedback = checked?.feedback;
  const correct = feedback?.correct ?? false;
  const streakBanner = correct && feedback?.rightInARow === IN_A_ROW;
  const momentLine = checked?.moment.line
    ? t(checked.moment.line.key, checked.moment.line.values ?? {})
    : null;

  const spoken = !feedback
    ? ''
    : correct
      ? [streakBanner ? t('lesson.threeInARow') : '', t('lesson.correct')].join(' ').trim()
      : [
          t('lesson.notQuite'),
          `${t('lesson.rightAnswer')} ${rightAnswer}.`,
          feedback.explain,
          feedback.willRepeat ? t('lesson.comesBack') : '',
        ]
          .join(' ')
          .trim();

  // The result and the explanation are read out; focus then sits on Continue (Sheet's focusRef).
  useEffect(() => {
    if (spoken) AccessibilityInfo.announceForAccessibilityWithOptions(spoken, { queue: true });
  }, [spoken]);

  const tone = correct ? 'successText' : 'errorText';
  return (
    <Sheet
      visible={feedback !== undefined}
      tone={correct ? 'success' : 'error'}
      focusRef={continueRef}
      footer={
        <Button
          ref={continueRef}
          label={t('common.continue')}
          variant={correct ? 'success' : 'danger'}
          onPress={onContinue}
          fullWidth
        />
      }
    >
      <View style={styles.header}>
        {correct ? (
          <PopIn trigger={feedback ? 1 : 0}>
            <Ionicons
              name="checkmark-circle"
              size={sizes.iconLarge}
              color={colors[tone]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            />
          </PopIn>
        ) : (
          <Ionicons
            name="close-circle"
            size={sizes.iconLarge}
            color={colors[tone]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        )}
        <View style={styles.title}>
          <Text variant="title" color={tone}>
            {correct ? t('lesson.correct') : t('lesson.notQuite')}
          </Text>
          {momentLine ? (
            <Text variant="label" color={tone}>
              {momentLine}
            </Text>
          ) : null}
        </View>
        {checked ? <Hero mood={checked.moment.mood} size="s" /> : null}
      </View>
      {feedback && !correct ? (
        <>
          <Text color="errorText">
            <Text variant="label" color="errorText">
              {t('lesson.rightAnswer')}
            </Text>{' '}
            {rightAnswer}
          </Text>
          <Text>{feedback.explain}</Text>
          {feedback.willRepeat ? <Text color="textMuted">{t('lesson.comesBack')}</Text> : null}
        </>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  title: { flex: 1 },
});
