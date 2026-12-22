import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import Svg from 'react-native-svg';

import { useTheme } from '../theme';
import { heroColors } from '../tokens';
import { flamePaths } from './flame';
import type { FlameStreak } from './HeroStreak';
import { lampStyle, type LampStyleId } from './lampStyles';
import type { HeroMood } from './moods';
import {
  ArmsBack,
  ArmsFront,
  Book,
  EyeWhites,
  FaceLines,
  FlameDrops,
  hasOpenEyes,
  Lamp,
  Pupils,
  Shadow,
  Sparkles,
  ThoughtDot,
  WaveArm,
  WaveLines,
  Zzz,
} from './parts';
import { useHeroMotion } from './useHeroMotion';

/** Every layer is the whole drawing (same viewBox), so the parts line up between moods. */
const VIEWBOX = '-10 0 220 215';
export const HERO_ASPECT = 215 / 220;
/** A point of the drawing as a transform origin. */
const at = (x: number, y: number) => `${((x + 10) / 220) * 100}% ${(y / 215) * 100}%`;

function Layer({
  style,
  children,
  testID,
}: {
  style?: StyleProp<AnimatedStyle<StyleProp<ViewStyle>>>;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none" testID={testID}>
      <Svg width="100%" height="100%" viewBox={VIEWBOX}>
        {children}
      </Svg>
    </Animated.View>
  );
}

export type HeroFigureProps = {
  mood: HeroMood;
  /** Width in px. */
  px: number;
  /** Loops and reactions run (not with reduce motion, nor off screen or in the background). */
  moving: boolean;
  flameOnly?: boolean;
  /** Reduce motion: still poses, and fades instead of growth. */
  still: boolean;
  /** Thought dots, zzz, sparkles and wave lines (not below 64 px). */
  extras: boolean;
  flame: FlameStreak;
  /** The lamp style (D92): body, arms, handle, brows and collar; never the flame. */
  lampStyleId: LampStyleId;
};

/** The App lamp in one mood (docs/hero/HERO-SPEC.md), with its motions. */
export function HeroFigure(props: HeroFigureProps) {
  const { mood, px, moving, still, extras, flame, flameOnly, lampStyleId } = props;
  const { scheme } = useTheme();
  const { colors: look, pattern } = lampStyle(lampStyleId);
  const unit = px / 220;
  const { toH, fromH, styles: s } = useHeroMotion(mood, moving, still, unit, flame, flameOnly);
  const shadow = heroColors.shadow[scheme];
  const flameOrigin = { transformOrigin: at(100, 90) };

  return (
    <View
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={`hero-${mood}`}
    >
      <Layer style={[{ transformOrigin: at(100, 206) }, s.shadow]}>
        <Shadow color={shadow.color} opacity={shadow.opacity} />
      </Layer>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: at(100, 202) }, s.body]}>
        {mood === 'wave' ? (
          <Layer style={[{ transformOrigin: at(152, 140) }, s.arm]} testID="hero-wave-arm">
            <WaveArm look={look} />
          </Layer>
        ) : null}
        <Layer>
          <ArmsBack mood={mood} look={look} />
          <Lamp look={look} pattern={pattern} />
        </Layer>
        {fromH !== null && still ? (
          <Layer style={s.oldFlame}>
            <FlameDrops paths={flamePaths(fromH)} />
          </Layer>
        ) : null}
        <Layer
          style={[flameOrigin, s.flame]}
          testID={`hero-flame-${Math.round(fromH ?? toH)}-${Math.round(toH)}`}
        >
          <FlameDrops paths={flamePaths(toH)} />
        </Layer>
        {extras && mood === 'cheer' ? (
          <Layer style={[{ transformOrigin: at(100, 40) }, s.sparkle]} testID="hero-sparkles">
            <Sparkles />
          </Layer>
        ) : null}
        {hasOpenEyes(mood) ? (
          <Animated.View
            style={[StyleSheet.absoluteFill, { transformOrigin: at(100, 136) }, s.eyes]}
            testID="hero-eyes"
          >
            <Layer>
              <EyeWhites />
            </Layer>
            <Layer style={s.pupils}>
              <Pupils mood={mood} />
            </Layer>
          </Animated.View>
        ) : null}
        <Layer>
          <FaceLines mood={mood} look={look} />
          <ArmsFront mood={mood} look={look} />
        </Layer>
        {mood === 'reading' ? (
          <Layer testID="hero-book">
            <Book />
          </Layer>
        ) : null}
        {extras && mood === 'thinking' ? (
          <>
            <Layer style={s.dots[0]} testID="hero-thought-dots">
              <ThoughtDot index={0} look={look} />
            </Layer>
            <Layer style={s.dots[1]}>
              <ThoughtDot index={1} look={look} />
            </Layer>
            <Layer style={s.dots[2]}>
              <ThoughtDot index={2} look={look} />
            </Layer>
          </>
        ) : null}
        {extras && mood === 'wave' ? (
          <Layer testID="hero-wave-lines">
            <WaveLines look={look} />
          </Layer>
        ) : null}
        {extras && mood === 'sleepy' ? (
          <Layer style={s.zzz} testID="hero-zzz">
            <Zzz look={look} />
          </Layer>
        ) : null}
      </Animated.View>
    </View>
  );
}
