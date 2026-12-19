import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from './theme';
import {
  borderWidth,
  edgeDepth,
  motion,
  radius,
  sizes,
  springs,
  type CourseColorId,
} from './tokens';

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
  litWrap: { alignItems: 'center', justifyContent: 'center' },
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
