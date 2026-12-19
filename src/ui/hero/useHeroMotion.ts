import { useEffect } from 'react';
import {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { heroMotion as m, springs } from '../tokens';
import { flameHeight, MOOD_FLAME } from './flame';
import type { FlameStreak } from './HeroStreak';
import type { HeroMood } from './moods';
import { hasOpenEyes } from './parts';

const ease = Easing.inOut(Easing.quad);
const clamp01 = (v: number) => {
  'worklet';
  return Math.min(1, Math.max(0, v));
};

/**
 * The App lamp's motions (docs/hero/HERO-SPEC.md): each mood's still pose, then, when `moving`,
 * its loops and reactions, the blink, and the flame growing with the streak. Returns the styles of
 * the moving layers and the flame heights to draw.
 */
export function useHeroMotion(
  mood: HeroMood,
  moving: boolean,
  still: boolean,
  unit: number,
  flame: FlameStreak,
  flameOnly = false,
) {
  const lift = useSharedValue(0); // drawing units, negative is up
  const squash = useSharedValue(1);
  const shake = useSharedValue(0);
  const breathe = useSharedValue(0);
  const arm = useSharedValue(0);
  const blink = useSharedValue(0);
  const drift = useSharedValue(0);
  const flicker = useSharedValue(0);
  const flameMood = useSharedValue(mood === 'sleepy' ? MOOD_FLAME.sleepy.scale : 1);
  const lean = useSharedValue(0);
  const sparkle = useSharedValue(mood === 'cheer' ? 1 : 0);
  const dots = useSharedValue(3);
  const zzz = useSharedValue(0);
  const growth = useSharedValue(1);
  const swap = useSharedValue(1);

  // Each mood: its still pose, then (when moving) its motion.
  useEffect(() => {
    const all = [lift, squash, shake, breathe, arm, blink, drift, flicker, flameMood, lean];
    all.forEach((v) => cancelAnimation(v));
    [sparkle, dots, zzz].forEach((v) => cancelAnimation(v));
    lift.set(0);
    squash.set(1);
    shake.set(0);
    breathe.set(0);
    arm.set(0);
    blink.set(0);
    drift.set(0);
    flicker.set(0);
    lean.set(0);
    const restingFlame = mood === 'sleepy' ? MOOD_FLAME.sleepy.scale : 1;
    flameMood.set(restingFlame);
    sparkle.set(mood === 'cheer' ? 1 : 0);
    dots.set(3);
    zzz.set(0);
    if (!moving) return;

    const loop = (v: typeof lift, from: number, to: number, ms: number) => {
      v.set(from);
      v.set(withRepeat(withTiming(to, { duration: ms / 2, easing: ease }), -1, true));
    };
    const hop = (height: number) => {
      lift.set(
        withSequence(
          withTiming(-height, { duration: m.hop / 2, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: m.hop / 2, easing: Easing.in(Easing.quad) }),
        ),
      );
      squash.set(
        withSequence(
          withDelay(m.hop, withTiming(0.94, { duration: m.landSquash })),
          withTiming(1, { duration: m.landRecover }),
        ),
      );
    };

    loop(flicker, -1, 1, mood === 'sleepy' ? m.flicker * 1.6 : m.flicker);
    if (flameOnly) return () => cancelAnimation(flicker);
    switch (mood) {
      case 'idle':
        loop(breathe, 0, 1, m.breathe);
        break;
      case 'sleepy':
        loop(breathe, 0, 1, m.breatheSleepy);
        zzz.set(withRepeat(withTiming(1, { duration: m.zzz, easing: Easing.linear }), -1, false));
        break;
      case 'wave': {
        const swing = withSequence(
          withTiming(m.waveDegrees, { duration: m.waveSwing, easing: ease }),
          withTiming(-m.waveDegrees, { duration: m.waveSwing, easing: ease }),
        );
        arm.set(
          withSequence(withRepeat(swing, 3, false), withTiming(0, { duration: m.waveSwing })),
        );
        break;
      }
      case 'happy':
        hop(m.hopHeight);
        break;
      case 'cheer':
        hop(m.jumpHeight);
        sparkle.set(0);
        sparkle.set(
          withSequence(
            withDelay(m.hop / 2, withTiming(1, { duration: m.sparkles / 4 })),
            withDelay(m.sparkles / 2, withTiming(0, { duration: m.sparkles / 4 })),
          ),
        );
        flameMood.set(
          withSequence(
            withSpring(MOOD_FLAME.cheer.scale, springs.pop),
            withDelay(m.flare / 2, withSpring(1, springs.hero)),
          ),
        );
        break;
      case 'oops':
        shake.set(
          withSequence(
            withTiming(m.shakeDistance, { duration: m.shake }),
            withRepeat(
              withSequence(
                withTiming(-m.shakeDistance, { duration: m.shake }),
                withTiming(m.shakeDistance, { duration: m.shake }),
              ),
              2,
              false,
            ),
            withTiming(0, { duration: m.shake }),
          ),
        );
        flameMood.set(
          withSequence(
            withTiming(MOOD_FLAME.oops.scale, { duration: m.oopsDip }),
            withDelay(m.flare / 2, withSpring(1, springs.hero)),
          ),
        );
        lean.set(
          withSequence(
            withTiming(MOOD_FLAME.oops.lean, { duration: m.oopsDip }),
            withDelay(m.flare / 2, withSpring(0, springs.hero)),
          ),
        );
        break;
      case 'thinking':
        dots.set(0);
        dots.set(withTiming(3, { duration: m.thoughtDot * 3, easing: Easing.linear }));
        break;
      case 'reading':
        loop(drift, -m.driftDistance, m.driftDistance, m.drift * 2);
        break;
    }

    // The blink: every 3–6 s, never in cheer or sleepy.
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (hasOpenEyes(mood)) {
      const next = () => {
        const wait = m.blinkEveryMin + Math.random() * (m.blinkEveryMax - m.blinkEveryMin);
        timer = setTimeout(() => {
          blink.set(
            withSequence(
              withTiming(1, { duration: m.blink / 2 }),
              withTiming(0, { duration: m.blink / 2 }),
            ),
          );
          next();
        }, wait);
      };
      next();
    }
    return () => {
      if (timer) clearTimeout(timer);
      [...all, sparkle, dots, zzz].forEach((v) => cancelAnimation(v));
    };
  }, [
    mood,
    moving,
    flameOnly,
    lift,
    squash,
    shake,
    breathe,
    arm,
    blink,
    drift,
    flicker,
    flameMood,
    lean,
    sparkle,
    dots,
    zzz,
  ]);

  // The streak moment: the flame grows from the size it last showed (a fade with reduce motion).
  const toH = flameHeight(flame.streak);
  const fromH = flame.from === null ? null : flameHeight(flame.from);
  useEffect(() => {
    if (fromH === null) return;
    if (still) {
      swap.set(0);
      swap.set(withTiming(1, { duration: m.crossFade * 2, reduceMotion: ReduceMotion.Never }));
    } else {
      growth.set(fromH / toH);
      growth.set(withSpring(1, springs.hero));
    }
  }, [fromH, toH, still, growth, swap]);

  const shadowStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: 1 + lift.get() / 40 }],
  }));
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: shake.get() * unit },
      { translateY: lift.get() * unit },
      { scaleY: squash.get() * (1 + 0.02 * breathe.get()) },
    ],
  }));
  const armStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${arm.get()}deg` }] }));
  const eyesStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: 1 - 0.9 * blink.get() }] }));
  const pupilsStyle = useAnimatedStyle(() => ({ transform: [{ translateX: drift.get() * unit }] }));
  const flameStyle = useAnimatedStyle(() => {
    const size = growth.get() * flameMood.get();
    return {
      opacity: swap.get(),
      transform: [
        { rotate: `${lean.get()}rad` },
        { skewX: `${flicker.get() * 2}deg` },
        { scaleX: size * (1 - 0.03 * flicker.get()) },
        { scaleY: size * (1 + 0.05 * flicker.get()) },
      ],
    };
  });
  const oldFlameStyle = useAnimatedStyle(() => ({ opacity: 1 - swap.get() }));
  const sparkleStyle = useAnimatedStyle(() => ({
    opacity: sparkle.get(),
    transform: [{ scale: 0.6 + 0.4 * sparkle.get() }],
  }));
  const dot0 = useAnimatedStyle(() => ({ opacity: clamp01(dots.get()) }));
  const dot1 = useAnimatedStyle(() => ({ opacity: clamp01(dots.get() - 1) }));
  const dot2 = useAnimatedStyle(() => ({ opacity: clamp01(dots.get() - 2) }));
  const zzzStyle = useAnimatedStyle(() => ({
    opacity: moving ? 1 - zzz.get() : 1,
    transform: [{ translateY: -12 * unit * zzz.get() }],
  }));

  return {
    toH,
    fromH,
    styles: {
      shadow: shadowStyle,
      body: bodyStyle,
      arm: armStyle,
      eyes: eyesStyle,
      pupils: pupilsStyle,
      flame: flameStyle,
      oldFlame: oldFlameStyle,
      sparkle: sparkleStyle,
      dots: [dot0, dot1, dot2] as const,
      zzz: zzzStyle,
    },
  };
}
