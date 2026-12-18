import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Text } from './Text';
import { useTheme } from './theme';
import { motion, sizes } from './tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = sizes.progressRing;
const STROKE = sizes.progressRingStroke;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;
/** Inner ring diameter is 96 px: cap inner text scale and hide the decorative check at large scales. */
const RING_MAX_FONT_SCALE = 1.35;
const HIDE_CHECK_AT_FONT_SCALE = 1.3;

export type ProgressRingProps = {
  minutes: number;
  goal: number;
  /** Starting minutes on mount (e.g. S09 Lesson complete), so the ring visibly fills. */
  fromMinutes?: number;
};

/** Today's minutes against the goal. Gold with a check when the goal is met. */
export function ProgressRing({ minutes, goal, fromMinutes }: ProgressRingProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const met = goal > 0 && minutes >= goal;
  const showCheck = met && fontScale <= HIDE_CHECK_AT_FONT_SCALE;
  const fraction = goal > 0 ? Math.min(1, minutes / goal) : 0;
  const start =
    fromMinutes !== undefined && goal > 0 ? Math.min(1, Math.max(0, fromMinutes / goal)) : fraction;
  const progress = useSharedValue(reduceMotion ? fraction : start);

  useEffect(() => {
    progress.set(withTiming(fraction, { duration: reduceMotion ? 0 : motion.streak }));
  }, [fraction, reduceMotion, progress]);

  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRCUMFERENCE * (1 - progress.get()),
  }));

  const label = [t('ui.ring', { minutes, goal }), met ? t('ui.goalMet') : null]
    .filter(Boolean)
    .join('. ');

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.wrap}>
      <Svg width={SIZE} height={SIZE}>
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          stroke={colors.border}
          strokeWidth={STROKE}
          fill="none"
        />
        <AnimatedCircle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={R}
          stroke={met ? colors.gold : colors.primary}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          fill="none"
          rotation={-90}
          originX={SIZE / 2}
          originY={SIZE / 2}
          animatedProps={ringProps}
        />
      </Svg>
      <View style={styles.center} importantForAccessibility="no-hide-descendants">
        {showCheck ? (
          <Ionicons
            testID="progress-ring-check"
            name="checkmark"
            size={sizes.iconLarge}
            color={colors.successText}
          />
        ) : null}
        <Text variant="heading" align="center" maxFontSizeMultiplier={RING_MAX_FONT_SCALE}>
          {minutes}
        </Text>
        <Text
          variant="caption"
          color="textMuted"
          align="center"
          maxFontSizeMultiplier={RING_MAX_FONT_SCALE}
        >
          {t('ui.ringOf', { goal })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
