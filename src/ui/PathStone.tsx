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

import { StoneLock, StoneShine } from './StoneArtwork';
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

export type StoneState = 'done' | 'current' | 'unlocked' | 'locked';

export type PathStoneProps = {
  state: StoneState;
  courseId: CourseColorId;
  /** The lesson title, read with the state ("…, locked"). */
  title: string;
  onPress?: () => void;
  /** The bigger stone at the end of a level. */
  milestone?: boolean;
};

const icons = { done: 'checkmark', current: 'star', unlocked: 'play' } as const;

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
  const depth = sizes.stoneDepth;
  const ringInset = spacing.s;

  useEffect(() => {
    if (state === 'current' && !reduceMotion) {
      pulse.set(withRepeat(withTiming(1, { duration: motion.streak }), -1, true));
    } else {
      cancelAnimation(pulse);
      pulse.set(0);
    }
    return () => cancelAnimation(pulse);
  }, [state, reduceMotion, pulse]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.6 - pulse.get() * 0.4,
    transform: [{ scale: 1 + pulse.get() * 0.06 }],
  }));
  const faceStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: reduceMotion ? 0 : pressOffset.get() }],
    opacity: reduceMotion && pressOffset.get() > 0 ? 0.8 : 1,
  }));

  const fill = locked ? theme.colors.locked : course.fill;
  const edge = locked ? theme.colors.edge : course.edge;
  const labelParts = [
    t(`ui.stone.${state}`, { title }),
    milestone ? t('ui.stone.milestone') : null,
  ];

  const press = (to: number) => {
    pressOffset.set(reduceMotion ? to : withTiming(to, { duration: motion.press }));
  };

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
      <View style={{ width: size, height: size + depth }}>
        {state === 'current' && (
          <Animated.View
            style={[
              styles.ring,
              {
                top: -ringInset,
                left: -ringInset,
                width: size + 2 * ringInset,
                height: size + depth + 2 * ringInset,
                borderColor: course.fill,
              },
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
          onPressIn={() => press(depth)}
          onPressOut={() => press(0)}
          style={{ width: size, height: size + depth }}
        >
          <View
            style={[styles.edge, { width: size, height: size, top: depth, backgroundColor: edge }]}
          />
          <Animated.View
            style={[styles.stone, { width: size, height: size, backgroundColor: fill }, faceStyle]}
          >
            <StoneShine edge={edge} />
            {state === 'locked' ? (
              <StoneLock size={milestone ? sizes.iconMilestone : sizes.iconLarge} />
            ) : (
              <Ionicons
                name={icons[state]}
                size={milestone ? sizes.iconMilestone : sizes.iconLarge}
                color={course.label}
              />
            )}
            {milestone && !locked && (
              <View style={[styles.medal, { backgroundColor: theme.colors.gold }]}>
                <Ionicons name="trophy" size={sizes.icon} color={theme.colors.onGold} />
              </View>
            )}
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
          style={[styles.stone, { width: size, height: size, backgroundColor: theme.colors.gold }]}
        >
          <Ionicons name="trophy" size={sizes.iconMilestone} color={theme.colors.onGold} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.l, flexShrink: 1 },
  medal: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    padding: spacing.xs,
    borderRadius: radius.round,
  },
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
