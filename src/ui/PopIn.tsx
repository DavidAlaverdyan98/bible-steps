import { useEffect, type ReactNode } from 'react';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion, springs } from './tokens';

export type PopInProps = {
  children: ReactNode;
  /** Change `trigger` to replay the pop (defaults to popping once on mount). */
  trigger?: number | boolean | string;
};

/** Pops its content in with a spring (e.g. right-answer check, "Three in a row!" banner); fades with reduce motion. */
export function PopIn({ children, trigger = 1 }: PopInProps) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(reduceMotion ? 1 : 0.6);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      scale.set(1);
      opacity.set(0);
      opacity.set(withTiming(1, { duration: motion.fade }));
      return;
    }
    scale.set(0.6);
    opacity.set(0);
    scale.set(withSpring(1, springs.pop));
    opacity.set(withTiming(1, { duration: motion.fade }));
  }, [trigger, reduceMotion, scale, opacity]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}
