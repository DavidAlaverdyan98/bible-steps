import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { HeroSheet, SheetBox } from '@/ui/HeroSheet';
import { Text } from '@/ui/Text';

import type { Checked } from './useLessonPlayer';

export type FeedbackSheetProps = {
  checked: Checked | null;
  rightAnswer: string;
  onContinue: () => void;
};

/** D38: the banner after this many right answers in a row. */
const IN_A_ROW = 3;

/** S08 for lessons and Practice. The player fires the moment exactly once, at Check. */
export function FeedbackSheet({ checked, rightAnswer, onContinue }: FeedbackSheetProps) {
  const { t } = useTranslation();
  const feedback = checked?.feedback;
  const correct = feedback?.correct ?? false;
  const title = correct ? t('lesson.correct') : t('lesson.notQuite');
  const momentLine = checked?.moment.line
    ? t(checked.moment.line.key, checked.moment.line.values ?? {})
    : null;
  const repeat = feedback?.willRepeat ? t('lesson.comesBack') : null;
  const spoken = feedback
    ? [
        correct && feedback.rightInARow === IN_A_ROW && t('lesson.threeInARow'),
        title,
        momentLine,
        !correct && t('lesson.rightAnswer'),
        !correct && rightAnswer,
        !correct && feedback.explain,
        repeat,
      ]
        .filter(Boolean)
        .join(' ')
    : '';

  useEffect(() => {
    if (spoken) AccessibilityInfo.announceForAccessibilityWithOptions(spoken, { queue: true });
  }, [spoken]);

  return (
    <HeroSheet
      visible={!!checked}
      variant={correct ? 'correct' : 'wrong'}
      title={title}
      line={momentLine}
      onRequestClose={onContinue}
      primary={{ label: correct ? t('common.continue') : t('lesson.gotIt'), onPress: onContinue }}
    >
      {feedback && !correct && (
        <>
          <SheetBox answer>
            <Text
              variant="caption"
              accessibilityRole="header"
              color="errorText"
              style={styles.caps}
            >
              {t('lesson.rightAnswer')}
            </Text>
            <Text variant="button">{rightAnswer}</Text>
            <Text variant="label" color="textMuted">
              {feedback.explain}
            </Text>
          </SheetBox>
          {repeat && (
            <Text variant="caption" color="textMuted">
              {repeat}
            </Text>
          )}
        </>
      )}
    </HeroSheet>
  );
}
const styles = StyleSheet.create({ caps: { textTransform: 'uppercase' } });
