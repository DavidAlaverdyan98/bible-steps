import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  StyleSheet,
  useWindowDimensions,
  View,
  type HostInstance,
} from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { Button } from '@/ui/Button';
import { Hero, type HeroMood } from '@/ui/hero/Hero';
import { PopIn } from '@/ui/PopIn';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing } from '@/ui/tokens';

import type { Checked } from './useLessonPlayer';

export type FeedbackSheetProps = {
  checked: Checked | null;
  rightAnswer: string;
  onContinue: () => void;
};

/** D38: the banner after this many right answers in a row. */
const IN_A_ROW = 3;

function FeedbackHero({ mood, glow }: { mood: HeroMood; glow: boolean }) {
  const { road } = useTheme();
  return (
    <View>
      {glow && (
        <Svg width={sizes.feedbackGlow} height={sizes.feedbackGlow} style={styles.glow}>
          <Defs>
            <RadialGradient id="answerGlow" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={road.glow} stopOpacity={0.7} />
              <Stop offset="0.5" stopColor={road.glow} stopOpacity={0.24} />
              <Stop offset="1" stopColor={road.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="50%" cy="50%" r="50%" fill="url(#answerGlow)" />
        </Svg>
      )}
      <Hero mood={mood} size="m" />
    </View>
  );
}

/** S08 for lessons and Practice. The player fires the moment exactly once, at Check. */
export function FeedbackSheet({ checked, rightAnswer, onContinue }: FeedbackSheetProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const continueRef = useRef<HostInstance>(null);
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

  // On a narrow screen or with large type the heading uses the full width below the lamp.
  const textWidth =
    Math.min(width, sizes.contentMaxWidth) - sizes.hero.m - spacing.s - 2 * spacing.l;
  const beside = textWidth >= sizes.feedbackTextMin * fontScale;
  return (
    <Sheet
      visible={!!checked}
      tone={correct ? 'success' : 'error'}
      focusRef={continueRef}
      edgeDecoration={checked && <FeedbackHero mood={checked.moment.mood} glow={correct} />}
      footer={
        <Button
          ref={continueRef}
          label={correct ? t('common.continue') : t('lesson.gotIt')}
          variant={correct ? 'correct' : 'acknowledge'}
          onPress={onContinue}
          fullWidth
        />
      }
    >
      <View style={beside && styles.beside}>
        {correct ? (
          <PopIn>
            <Text variant="title" color="successText">
              {title}
            </Text>
          </PopIn>
        ) : (
          <Text variant="title" color="errorText">
            {title}
          </Text>
        )}
        {momentLine && <Text variant="label">{momentLine}</Text>}
      </View>
      {feedback && !correct && (
        <>
          <View
            style={[
              styles.answer,
              { backgroundColor: colors.answerBox, borderColor: colors.answerBorder },
            ]}
          >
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
          </View>
          {repeat && (
            <Text variant="caption" color="textMuted">
              {repeat}
            </Text>
          )}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', left: (sizes.hero.m - sizes.feedbackGlow) / 2, top: spacing.xs },
  beside: { paddingLeft: sizes.hero.m + spacing.s },
  answer: {
    borderRadius: radius.m,
    borderWidth: borderWidth.thin,
    padding: spacing.m,
    gap: spacing.xs,
  },
  caps: { textTransform: 'uppercase' },
});
