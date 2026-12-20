import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from './theme';
import { radius, sizes, springs, type CourseColorId } from './tokens';

export type ProgressBarProps = {
  done: number;
  total: number;
  courseId?: CourseColorId;
  /** Fixed scene colours (the road's level card): fill and track instead of the theme's. */
  colors?: { fill: string; track: string };
  /** Read in place of "3 of 7". */
  accessibilityLabel?: string;
  /** Thinner than the default bar (`sizes.progressBar`). */
  height?: number;
};

/** A thick rounded bar that springs forward; read as "3 of 7". */
export function ProgressBar({
  done,
  total,
  courseId,
  colors,
  accessibilityLabel,
  height,
}: ProgressBarProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const fillColor = colors?.fill ?? (courseId ? theme.course(courseId).fill : theme.colors.primary);
  const fraction = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
  const progress = useSharedValue(fraction);

  useEffect(() => {
    progress.set(
      reduceMotion ? withTiming(fraction, { duration: 0 }) : withSpring(fraction, springs.progress),
    );
  }, [fraction, reduceMotion, progress]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? t('ui.progress', { done, total })}
      accessibilityValue={{ min: 0, max: total, now: done }}
      style={[
        styles.track,
        { backgroundColor: colors?.track ?? theme.colors.border },
        height !== undefined && { height },
      ]}
    >
      <Animated.View
        style={[
          styles.fill,
          { backgroundColor: fillColor },
          height !== undefined && { minWidth: height },
          fillStyle,
          fraction === 0 && styles.empty,
        ]}
      >
        <View style={[styles.shine, { backgroundColor: theme.colors.shine }]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: sizes.progressBar, borderRadius: radius.round, overflow: 'hidden', flex: 1 },
  fill: { height: '100%', borderRadius: radius.round, minWidth: sizes.progressBar },
  empty: { minWidth: 0, opacity: 0 },
  shine: {
    position: 'absolute',
    top: sizes.progressBar / 4,
    left: sizes.progressBar / 2,
    right: sizes.progressBar / 2,
    height: sizes.progressBar / 4,
    borderRadius: radius.round,
  },
});
