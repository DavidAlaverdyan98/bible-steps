import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, useWindowDimensions } from 'react-native';

import { HeroSheet, SheetBox } from '@/ui/HeroSheet';
import type { SheetCover } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

import type { Checked } from './useLessonPlayer';

export type FeedbackSheetProps = {
  checked: Checked | null;
  rightAnswer: string;
  /**
   * S08: the answer given, in words, when the exercise can't show it above the sheet (small phone,
   * large text). Null when both answers are in view.
   */
  yourAnswer?: string | null;
  /** Where the sheet's top is, so the exercise can keep its answers in view above it. */
  onCover?: (cover: SheetCover) => void;
  onContinue: () => void;
};

/** D38: the banner after this many right answers in a row. */
const IN_A_ROW = 3;
/** S08: the sheet takes at most this share of the screen; a long explanation scrolls inside it. */
const MAX_SHARE = 0.4;

/** S08 for lessons and Practice. The player fires the moment exactly once, at Check. */
export function FeedbackSheet({
  checked,
  rightAnswer,
  yourAnswer = null,
  onCover,
  onContinue,
}: FeedbackSheetProps) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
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
        yourAnswer !== null && `${t('lesson.yourAnswer')}: ${yourAnswer}`,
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
      passThrough
      maxHeight={Math.round(height * MAX_SHARE)}
      onCover={onCover}
      onRequestClose={onContinue}
      primary={{ label: correct ? t('common.continue') : t('lesson.gotIt'), onPress: onContinue }}
    >
      {feedback && yourAnswer !== null && (
        <SheetBox>
          <Text variant="caption" accessibilityRole="header" color="textMuted" style={styles.caps}>
            {t('lesson.yourAnswer')}
          </Text>
          <Text variant="button" color={correct ? 'successText' : 'errorText'}>
            {yourAnswer}
          </Text>
        </SheetBox>
      )}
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
