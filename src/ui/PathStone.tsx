import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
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
  springs,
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
  const pressOffset = useSharedValue(0);
  const size = milestone ? sizes.milestoneStone : sizes.pathStone;
  const locked = state === 'locked';
  const pressDuration = reduceMotion ? 0 : motion.press;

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
  const faceStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: pressOffset.get() }],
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
          onPressIn={() => {
            pressOffset.set(withTiming(edgeDepth, { duration: pressDuration }));
          }}
          onPressOut={() => {
            pressOffset.set(withTiming(0, { duration: pressDuration }));
          }}
          style={{ width: size, height: size + edgeDepth }}
        >
          <View
            style={[
              styles.edge,
              { width: size, height: size, top: edgeDepth, backgroundColor: edge },
            ]}
          />
          <Animated.View
            style={[
              styles.stone,
              { width: size, height: size, backgroundColor: fill },
              faceStyle,
            ]}
          >
            <Ionicons
              name={milestone && !locked ? 'trophy' : icons[state]}
              size={milestone ? sizes.iconMilestone : sizes.iconLarge}
              color={iconColor}
            />
          </Animated.View>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * S16 Level complete: the milestone stone lighting up in gold with an expanding glow ring and
 * spring pop (docs/design.md, "Motion"). Static and already lit with reduce motion.
 */
export function MilestoneStone({ courseId }: { courseId: CourseColorId }) {
  const theme = useTheme();
  const course = theme.course(courseId);
  const reduceMotion = useReducedMotion();
  const pop = useSharedValue(reduceMotion ? 1 : 0.75);
  const glow = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      pop.set(1);
      glow.set(1);
      return;
    }
    pop.set(0.75);
    pop.set(withSpring(1, springs.pop));
    glow.set(0);
    glow.set(withTiming(1, { duration: motion.levelComplete, easing: Easing.out(Easing.quad) }));
  }, [reduceMotion, pop, glow]);

  const stoneStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.get() }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0.35 : 0.85 * (1 - glow.get() * 0.65),
    transform: [{ scale: reduceMotion ? 1.18 : 0.92 + glow.get() * 0.34 }],
  }));

  const size = sizes.milestoneStone;
  return (
    <View
      testID="milestone-stone-lit"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.litWrap, { width: size, height: size + edgeDepth }]}
    >
      <Animated.View
        style={[
          styles.ring,
          { width: size, height: size, borderColor: theme.colors.gold },
          ringStyle,
        ]}
      />
      <Animated.View style={[{ width: size, height: size + edgeDepth }, stoneStyle]}>
        <View
          style={[
            styles.edge,
            { width: size, height: size, top: edgeDepth, backgroundColor: course.edge },
          ]}
        />
        <View
          style={[
            styles.stone,
            { width: size, height: size, backgroundColor: theme.colors.gold },
          ]}
        >
          <Ionicons name="trophy" size={sizes.iconMilestone} color={theme.colors.onGold} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xs },
  litWrap: { alignItems: 'center', justifyContent: 'center' },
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
  edge: {
    position: 'absolute',
    borderRadius: radius.round,
  },
  stone: {
    borderRadius: radius.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
