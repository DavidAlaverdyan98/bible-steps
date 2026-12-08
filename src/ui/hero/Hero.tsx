import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { SpeechBubble } from '../SpeechBubble';
import { motion, sizes, spacing } from '../tokens';
import { Flame, LampBody } from './LampFigure';
import type { HeroMood, HeroSize } from './moods';

export type { HeroMood, HeroSize } from './moods';

export type HeroProps = {
  mood: HeroMood;
  size?: HeroSize;
  /** A short translated line (under 60 characters), shown in a speech bubble and read aloud. */
  say?: string;
};

/**
 * The hero (D36). Screens only ever use this component, so the animated character can replace
 * the placeholder in Step 3 without touching them. With reduce motion it holds a still pose.
 */
export function Hero({ mood, size = 'm', say }: HeroProps) {
  const reduceMotion = useReducedMotion();
  const px = sizes.hero[size];
  const blink = useSharedValue(0);
  const lift = useSharedValue(0); // 0..1, up
  const tilt = useSharedValue(0); // degrees
  const breathe = useSharedValue(0); // 0..1
  const flicker = useSharedValue(0); // 0..1

  useEffect(() => {
    const all = [blink, lift, tilt, breathe, flicker];
    all.forEach((v) => {
      cancelAnimation(v);
      v.set(0);
    });
    if (reduceMotion) return;

    const ease = Easing.inOut(Easing.quad);
    const loop = (v: typeof lift, to: number, ms: number) => {
      v.set(withRepeat(withTiming(to, { duration: ms, easing: ease }), -1, true));
    };

    if (mood !== 'cheer' && mood !== 'sleepy') {
      blink.set(
        withRepeat(
          withSequence(
            withDelay(motion.blinkEvery, withTiming(1, { duration: motion.blink })),
            withTiming(0, { duration: motion.blink }),
          ),
          -1,
        ),
      );
    }
    loop(flicker, 1, mood === 'sleepy' ? 1400 : 500);

    switch (mood) {
      case 'idle':
      case 'reading':
        loop(breathe, 1, 1600);
        break;
      case 'sleepy':
        loop(breathe, 1, 2400);
        break;
      case 'wave':
        loop(tilt, 8, 300);
        break;
      case 'happy':
        loop(lift, 0.5, 350);
        break;
      case 'cheer':
        loop(lift, 1, 280);
        break;
      case 'oops':
        tilt.set(
          withSequence(
            withTiming(-6, { duration: motion.wrong / 4 }),
            withTiming(6, { duration: motion.wrong / 2 }),
            withTiming(0, { duration: motion.wrong / 4 }),
          ),
        );
        break;
      case 'thinking':
        tilt.set(withTiming(-8, { duration: 600, easing: ease }));
        break;
    }
    return () => all.forEach((v) => cancelAnimation(v));
  }, [mood, reduceMotion, blink, lift, tilt, breathe, flicker]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -lift.get() * px * 0.12 },
      { rotate: `${tilt.get()}deg` },
      { scaleY: 1 + breathe.get() * 0.03 },
    ],
  }));
  const flameStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: 1 + flicker.get() * 0.1 }, { scaleX: 1 - flicker.get() * 0.05 }],
  }));

  return (
    <View style={styles.wrap}>
      {say ? <SpeechBubble text={say} /> : null}
      <Animated.View
        style={[{ width: px, height: px }, bodyStyle]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID={`hero-${mood}`}
      >
        <LampBody mood={mood} blink={blink} />
        <Animated.View
          style={[
            styles.flame,
            { width: px * 0.4, height: px * 0.5, left: px * 0.3, top: -px * 0.11 },
            flameStyle,
          ]}
        >
          <Flame small={mood === 'sleepy'} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.s },
  flame: { position: 'absolute', transformOrigin: 'bottom' },
});
