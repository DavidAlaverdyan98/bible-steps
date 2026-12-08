import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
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
 * Before Check: `idle` or `selected`. After Check: `correct` (chosen and right), `wrong` (chosen,
 * not right) or `answer` (the right answer, not chosen).
 */
export type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'answer';

export type OptionCardProps = {
  text: string;
  /** 1-based position, read as "option 2 of 4". */
  position: number;
  total: number;
  state: OptionState;
  onPress: () => void;
  /** After Check the options can't change. */
  disabled?: boolean;
};

const looks: Record<OptionState, { face: keyof Colors; edge: keyof Colors; border: keyof Colors }> =
  {
    idle: { face: 'surface', edge: 'edge', border: 'border' },
    selected: { face: 'primarySoft', edge: 'primaryEdge', border: 'primary' },
    correct: { face: 'successSoft', edge: 'successEdge', border: 'success' },
    wrong: { face: 'errorSoft', edge: 'errorEdge', border: 'error' },
    answer: { face: 'successSoft', edge: 'successEdge', border: 'success' },
  };

const statusKey = {
  correct: 'ui.optionCorrect',
  wrong: 'ui.optionWrong',
  answer: 'ui.optionAnswer',
} as const;

/** An answer option with radio semantics. Right and wrong show an icon and words, not only colour. */
export function OptionCard({ text, position, total, state, onPress, disabled }: OptionCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const shift = useSharedValue(0);
  const motionStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }, { translateX: shift.get() }],
  }));

  useEffect(() => {
    if (reduceMotion) return;
    const half = motion.select / 2;
    const step = motion.wrong / 6;
    const d = motion.shakeDistance;
    if (state === 'selected') {
      scale.set(
        withSequence(
          withTiming(motion.selectScale, { duration: half }),
          withTiming(1, { duration: half }),
        ),
      );
    } else if (state === 'wrong') {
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
  const option = t('ui.option', { text, position, total });
  const label =
    state === 'correct' || state === 'wrong' || state === 'answer'
      ? `${option}, ${t(statusKey[state])}`
      : option;
  const checked = state === 'selected' || state === 'correct' || state === 'wrong';
  const rightAnswer = state === 'correct' || state === 'answer';

  return (
    <Animated.View style={motionStyle}>
      <Pressable3D
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ checked, disabled: !!disabled }}
        disabled={disabled}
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
          {rightAnswer && (
            <Ionicons name="checkmark-circle" size={sizes.icon} color={colors.successText} />
          )}
          {state === 'wrong' && (
            <Ionicons name="close-circle" size={sizes.icon} color={colors.errorText} />
          )}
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
    gap: spacing.m,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.m,
  },
  text: { flex: 1 },
});
