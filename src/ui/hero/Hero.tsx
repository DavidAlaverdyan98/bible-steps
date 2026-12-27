import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  LayoutAnimationConfig,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { SpeechBubble } from '../SpeechBubble';
import { heroMotion, sizes, spacing, springs } from '../tokens';
import { HERO_ASPECT, HeroFigure } from './HeroFigure';
import { useFlameStreak } from './HeroStreak';
import { useLampStyle } from './LampStyleContext';
import type { LampStyleId } from './lampStyles';
import type { HeroMood, HeroSize } from './moods';
import { useHeroActive } from './useHeroActive';

export type { HeroMood, HeroSize } from './moods';
export type { LampStyleId } from './lampStyles';
export { HERO_ASPECT } from './HeroFigure';

export type HeroProps = {
  mood: HeroMood;
  size?: HeroSize;
  /** D36: an overlay shows the current flame without claiming the completion's growth. */
  showStreakGrowth?: boolean;
  /** S05 limits motion to the visible flame. */
  roadMotion?: 'flame' | 'still';
  /** A short translated line (under 60 characters), shown in a speech bubble and read aloud. */
  say?: string;
  /**
   * The lamp style (D92). Default: the one `LampStyleProvider` gives (the signed-in user's lamp),
   * else the original. The flame never changes with it.
   */
  lampStyle?: LampStyleId;
};

// With reduce motion, moods change by a short cross-fade: allowed even then (HERO-SPEC).
const fadeIn = FadeIn.duration(heroMotion.crossFade).reduceMotion(ReduceMotion.Never);
const fadeOut = FadeOut.duration(heroMotion.crossFade).reduceMotion(ReduceMotion.Never);

/**
 * The hero, the App lamp (D36, docs/hero/HERO-SPEC.md). Screens only ever use this component.
 * Its flame is the streak (HeroStreakProvider). It moves only while its screen is in view and the
 * app is in the foreground; with reduce motion it holds still poses and cross-fades between them.
 */
export function Hero({
  mood,
  size = 'm',
  say,
  roadMotion,
  showStreakGrowth = true,
  lampStyle,
}: HeroProps) {
  const contextLamp = useLampStyle();
  const reduceMotion = useReducedMotion();
  const active = useHeroActive();
  const flame = useFlameStreak(active && !roadMotion && showStreakGrowth);
  const px = sizes.hero[size];
  const width = useSharedValue(px);

  useEffect(() => {
    width.set(reduceMotion ? px : withSpring(px, springs.hero));
  }, [px, reduceMotion, width]);

  const box = useAnimatedStyle(() => ({ width: width.get(), height: width.get() * HERO_ASPECT }));

  return (
    <View style={styles.wrap}>
      {say ? <SpeechBubble text={say} /> : null}
      <Animated.View style={box}>
        {/* The first pose appears at once; later mood changes fade (reduce motion only). */}
        <LayoutAnimationConfig skipEntering>
          <Animated.View
            key={reduceMotion ? mood : 'hero'}
            entering={reduceMotion ? fadeIn : undefined}
            exiting={reduceMotion ? fadeOut : undefined}
            style={StyleSheet.absoluteFill}
          >
            <HeroFigure
              mood={mood}
              px={px}
              moving={active && !reduceMotion && roadMotion !== 'still'}
              flameOnly={Boolean(roadMotion)}
              still={reduceMotion}
              extras={!roadMotion && px >= sizes.heroExtrasMin}
              flame={flame}
              lampStyleId={lampStyle ?? contextLamp}
            />
          </Animated.View>
        </LayoutAnimationConfig>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { alignItems: 'center', gap: spacing.s } });
