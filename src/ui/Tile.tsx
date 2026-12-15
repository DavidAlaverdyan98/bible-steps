import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Pressable3D } from './Pressable3D';
import { Text } from './Text';
import { useTheme } from './theme';
import { motion, radius, sizes, spacing, type Colors } from './tokens';

/**
 * `idle` or `selected` while answering; `locked` for a matched pair (it can't be pressed); after a
 * try or Check, `correct` or `wrong`.
 */
export type TileState = 'idle' | 'selected' | 'correct' | 'wrong' | 'locked';

export type TileProps = {
  text: string;
  /** The full screen-reader label, including the state in words (the caller knows the context). */
  label: string;
  hint?: string;
  state: TileState;
  onPress: () => void;
  disabled?: boolean;
};

const looks: Record<TileState, { face: keyof Colors; edge: keyof Colors; border: keyof Colors }> = {
  idle: { face: 'surface', edge: 'edge', border: 'border' },
  selected: { face: 'primarySoft', edge: 'primaryEdge', border: 'primary' },
  correct: { face: 'successSoft', edge: 'successEdge', border: 'success' },
  wrong: { face: 'errorSoft', edge: 'errorEdge', border: 'error' },
  locked: { face: 'successSoft', edge: 'successEdge', border: 'success' },
};

/** A tile for match pairs and put-in-order (S07): a 3D button; right and wrong also have icons. */
export function Tile({ text, label, hint, state, onPress, disabled }: TileProps) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const shift = useSharedValue(0);
  const motionStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }, { translateX: shift.get() }],
  }));

  useEffect(() => {
    if (reduceMotion) return;
    if (state === 'selected') {
      const half = motion.select / 2;
      scale.set(
        withSequence(
          withTiming(motion.selectScale, { duration: half }),
          withTiming(1, { duration: half }),
        ),
      );
    } else if (state === 'wrong') {
      const step = motion.wrong / 6;
      const d = motion.shakeDistance;
      shift.set(
        withSequence(
          withTiming(-d, { duration: step }),
          withTiming(d, { duration: step * 2 }),
          withTiming(-d / 2, { duration: step }),
          withTiming(0, { duration: step * 2 }),
        ),
      );
    }
  }, [state, reduceMotion, scale, shift]);

  const look = looks[state];
  const off = disabled === true || state === 'locked';
  return (
    <Animated.View style={motionStyle}>
      <Pressable3D
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ selected: state === 'selected', disabled: off }}
        disabled={off}
        onPress={onPress}
        faceColor={colors[look.face]}
        edgeColor={colors[look.edge]}
        borderColor={colors[look.border]}
        radius={radius.m}
        faceStyle={styles.face}
      >
        <View style={styles.row}>
          <Text variant="label" style={styles.text}>
            {text}
          </Text>
          {state === 'correct' || state === 'locked' ? (
            <Ionicons name="checkmark-circle" size={sizes.icon} color={colors.successText} />
          ) : null}
          {state === 'wrong' ? (
            <Ionicons name="close-circle" size={sizes.icon} color={colors.errorText} />
          ) : null}
        </View>
      </Pressable3D>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  face: { minHeight: sizes.optionMinHeight, justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.m,
  },
  text: { flex: 1 },
});
