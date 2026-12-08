import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Text } from './Text';
import { useTheme } from './theme';
import {
  borderWidth,
  edgeDepth,
  motion,
  radius,
  sizes,
  spacing,
  type CourseColorId,
} from './tokens';

export type StoneState = 'done' | 'current' | 'locked';

export type PathStoneProps = {
  state: StoneState;
  courseId: CourseColorId;
  /** The lesson title, read with the state ("…, locked"). */
  title: string;
  onPress?: () => void;
  /** The bigger stone at the end of a level. */
  milestone?: boolean;
};

const icons = { done: 'checkmark', current: 'star', locked: 'lock-closed' } as const;

/** A lesson on the path. Locked stones can't be pressed and say so. */
export function PathStone({ state, courseId, title, onPress, milestone = false }: PathStoneProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const course = theme.course(courseId);
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0);
  const size = milestone ? sizes.milestoneStone : sizes.pathStone;
  const locked = state === 'locked';

  useEffect(() => {
    if (state === 'current' && !reduceMotion) {
      pulse.set(withRepeat(withTiming(1, { duration: motion.streak }), -1, true));
    } else {
      cancelAnimation(pulse);
      pulse.set(0);
    }
  }, [state, reduceMotion, pulse]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.6 - pulse.get() * 0.4,
    transform: [{ scale: 1 + pulse.get() * 0.15 }],
  }));

  const fill = locked ? theme.colors.locked : course.fill;
  const edge = locked ? theme.colors.border : course.edge;
  const iconColor = locked ? theme.colors.textMuted : course.label;
  const labelParts = [
    t(`ui.stone.${state}`, { title }),
    milestone ? t('ui.stone.milestone') : null,
  ];

  return (
    <View style={styles.wrap}>
      {state === 'current' && (
        <View
          style={[
            styles.bubble,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          <Text variant="label" color="primaryText" importantForAccessibility="no">
            {t('ui.stone.start')}
          </Text>
        </View>
      )}
      <View style={{ width: size, height: size + edgeDepth }}>
        {state === 'current' && (
          <Animated.View
            style={[
              styles.ring,
              { width: size, height: size, borderColor: course.fill },
              ringStyle,
            ]}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={labelParts.filter(Boolean).join(', ')}
          accessibilityState={{ disabled: locked }}
          disabled={locked || !onPress}
          onPress={onPress}
          style={({ pressed }) => [
            styles.stone,
            {
              width: size,
              height: size,
              backgroundColor: fill,
              borderBottomColor: edge,
              transform: [{ translateY: pressed && !reduceMotion ? edgeDepth / 2 : 0 }],
            },
          ]}
        >
          <Ionicons
            name={milestone && !locked ? 'trophy' : icons[state]}
            size={milestone ? sizes.iconMilestone : sizes.iconLarge}
            color={iconColor}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xs },
  bubble: {
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.xs,
  },
  ring: {
    position: 'absolute',
    borderRadius: radius.round,
    borderWidth: borderWidth.ring,
  },
  stone: {
    borderRadius: radius.round,
    borderBottomWidth: edgeDepth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
