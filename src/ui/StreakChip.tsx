import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Text } from './Text';
import { useTheme } from './theme';
import { motion, sizes, spacing, springs, typography } from './tokens';

export type StreakChipProps = {
  days: number;
  /** Previous streak on S09: when `days > fromDays`, the number flips up and the flame pops. */
  fromDays?: number;
};

const FLIP_DISTANCE = typography.heading.lineHeight;

/** Flame + number; read as "Streak: 5 days". */
export function StreakChip({ days, fromDays }: StreakChipProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const grew = fromDays !== undefined && days > fromDays;
  const flip = useSharedValue(grew && !reduceMotion ? 0 : 1);
  const flameScale = useSharedValue(1);

  useEffect(() => {
    if (!grew || reduceMotion) {
      flip.set(1);
      flameScale.set(1);
      return;
    }
    flip.set(0);
    flip.set(withTiming(1, { duration: motion.wrong, easing: Easing.out(Easing.quad) }));
    flameScale.set(withSequence(withSpring(1.25, springs.pop), withSpring(1, springs.hero)));
  }, [days, fromDays, grew, reduceMotion, flip, flameScale]);

  const flameStyle = useAnimatedStyle(() => ({
    transform: [{ scale: flameScale.get() }],
  }));
  const incomingStyle = useAnimatedStyle(() => ({
    opacity: flip.get(),
    transform: [{ translateY: (1 - flip.get()) * FLIP_DISTANCE }],
  }));
  const outgoingStyle = useAnimatedStyle(() => ({
    opacity: 1 - flip.get(),
    transform: [{ translateY: -flip.get() * FLIP_DISTANCE }],
  }));

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('ui.streak', { count: days })}
      style={styles.chip}
    >
      <Animated.View style={flameStyle}>
        <Ionicons name="flame" size={sizes.icon} color={colors.streak} />
      </Animated.View>
      {grew && !reduceMotion ? (
        <View style={styles.flipBox} importantForAccessibility="no-hide-descendants">
          <Animated.View style={[styles.outgoing, outgoingStyle]}>
            <Text variant="heading" color="streakText">
              {fromDays}
            </Text>
          </Animated.View>
          <Animated.View style={incomingStyle}>
            <Text variant="heading" color="streakText">
              {days}
            </Text>
          </Animated.View>
        </View>
      ) : (
        <Text variant="heading" color="streakText">
          {days}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: sizes.touchTarget,
  },
  flipBox: { overflow: 'hidden', justifyContent: 'center' },
  outgoing: { position: 'absolute', left: 0, right: 0 },
});
