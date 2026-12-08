import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useTheme } from './theme';
import { motion, sizes, type CourseColorId } from './tokens';

type Piece = {
  x: number;
  drift: number;
  spin: number;
  delay: number;
  color: string;
  round: boolean;
};

export type ConfettiProps = {
  /** Each change of `burstKey` fires one burst. */
  burstKey: number;
  courseId?: CourseColorId;
  count?: number;
  /** Injected for tests; the app uses Math.random. */
  random?: () => number;
};

function makePieces(count: number, palette: string[], random: () => number): Piece[] {
  return Array.from({ length: count }, (_, i) => ({
    x: random(),
    drift: (random() - 0.5) * 2,
    spin: (random() - 0.5) * 4,
    delay: random() * (motion.lessonComplete / 5),
    color: palette[i % palette.length] ?? palette[0] ?? '',
    round: random() > 0.5,
  }));
}

/** A burst of falling pieces in the course and gold colours. Nothing at all with reduce motion. */
export function Confetti({
  burstKey,
  courseId = 'simple-bible',
  count = 36,
  random = Math.random,
}: ConfettiProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const palette = [
    theme.course(courseId).fill,
    theme.colors.gold,
    theme.colors.primary,
    theme.colors.streak,
  ];
  const [pieces] = useState(() => makePieces(count, palette, random));
  const fall = useSharedValue(0);

  useEffect(() => {
    if (burstKey === 0 || reduceMotion) return;
    fall.set(0);
    fall.set(withTiming(1, { duration: motion.lessonComplete, easing: Easing.in(Easing.quad) }));
  }, [burstKey, reduceMotion, fall]);

  if (reduceMotion || burstKey === 0) return null;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {pieces.map((piece, i) => (
        <ConfettiPiece key={i} piece={piece} fall={fall} width={width} height={height} />
      ))}
    </View>
  );
}

function ConfettiPiece({
  piece,
  fall,
  width,
  height,
}: {
  piece: Piece;
  fall: SharedValue<number>;
  width: number;
  height: number;
}) {
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, fall.get() - piece.delay / motion.lessonComplete);
    return {
      opacity: fall.get() >= 1 ? 0 : 1,
      transform: [
        { translateX: piece.x * width + piece.drift * width * 0.15 * t },
        { translateY: -sizes.confettiPiece + t * (height + sizes.confettiPiece) },
        { rotate: `${piece.spin * 360 * t}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.piece,
        { backgroundColor: piece.color, borderRadius: piece.round ? sizes.confettiPiece : 2 },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  piece: {
    position: 'absolute',
    width: sizes.confettiPiece,
    height: sizes.confettiPiece * 1.4,
  },
});
