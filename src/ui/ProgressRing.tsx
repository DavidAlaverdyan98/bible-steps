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
import { borderWidth, motion, sizes, spacing, typography } from './tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = sizes.progressRing;
const STROKE = sizes.progressRingStroke;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;
const HIDE_CHECK_AT_FONT_SCALE = 1.3;

/**
 * The text sits in a fixed box that fits inside the ring with clear space all round: its corners
 * stay inside a circle `RING_TEXT_CLEARANCE` smaller than the ring's hole. Lines that are still too
 * wide (3-digit minutes, Armenian) shrink to fit, and the text grows at most to RING_MAX_FONT_SCALE.
 */
export const RING_TEXT_CLEARANCE = spacing.s;
export const RING_TEXT_WIDTH = 56;
export const RING_MAX_FONT_SCALE = 1.2;
/** The two lines (minutes, caption) at the largest text. */
export const RING_TEXT_HEIGHT =
  (typography.heading.lineHeight + typography.caption.lineHeight) * RING_MAX_FONT_SCALE;
export const RING_HOLE = SIZE - 2 * STROKE;

/** The caption under the minutes: "of 10 min", or just "min" once the goal is passed. */
export function ringCaption(minutes: number, goal: number) {
  return goal > 0 && minutes > goal
    ? ({ key: 'ui.ringUnit' } as const)
    : ({ key: 'ui.ringOf', goal } as const);
}

/** The check sits on the ring itself, top right, so it never crowds the text. */
const BADGE = sizes.icon;
const badgeAt = SIZE / 2 + R * Math.SQRT1_2 - BADGE / 2;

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
  const caption = ringCaption(minutes, goal);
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
        <View testID="progress-ring-text" style={styles.text}>
          <Text
            variant="heading"
            align="center"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
            maxFontSizeMultiplier={RING_MAX_FONT_SCALE}
          >
            {minutes}
          </Text>
          <Text
            variant="caption"
            color="textMuted"
            align="center"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
            maxFontSizeMultiplier={RING_MAX_FONT_SCALE}
          >
            {caption.key === 'ui.ringUnit' ? t(caption.key) : t(caption.key, { goal })}
          </Text>
        </View>
      </View>
      {showCheck ? (
        <View
          style={[styles.badge, { backgroundColor: colors.gold, borderColor: colors.background }]}
          importantForAccessibility="no-hide-descendants"
        >
          <Ionicons
            testID="progress-ring-check"
            name="checkmark"
            size={BADGE - 2 * borderWidth.thin - spacing.xs}
            color={colors.onGold}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  text: { width: RING_TEXT_WIDTH, maxHeight: RING_TEXT_HEIGHT, alignItems: 'center' },
  badge: {
    position: 'absolute',
    left: badgeAt,
    top: SIZE - badgeAt - BADGE,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    borderWidth: borderWidth.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
