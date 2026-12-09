import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { FillGap } from '@/domain/types.ts';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { gapParts } from './answers';
import { choiceOf } from './choice';
import { ChoiceExercise } from './ChoiceExercise';

export type FillGapExerciseProps = {
  exercise: FillGap;
  /** Option file indices in the order shown (D33). */
  order: number[];
  selected: number | null;
  checked: boolean;
  onSelect: (index: number) => void;
};

/** The visible gap, as wide as a short word. */
const BLANK = '______';

/** Fill the gap (S07): the sentence with a gap, then a word bank; the chosen word fills the gap. */
export function FillGapExercise({
  exercise,
  order,
  selected,
  checked,
  onSelect,
}: FillGapExerciseProps) {
  const { t } = useTranslation();
  const [before, after] = gapParts(exercise.text);
  const word = selected === null ? null : (exercise.options[selected] ?? null);
  const choice = choiceOf(exercise, { true: '', false: '' });

  return (
    <View style={styles.body}>
      <Text
        variant="prompt"
        accessibilityLabel={t('lesson.sentence', {
          text: `${before}${word ?? t('lesson.gap')}${after}`,
        })}
      >
        {before}
        <Text variant="prompt" color={word ? 'primaryText' : 'textMuted'} style={styles.gap}>
          {word ?? BLANK}
        </Text>
        {after}
      </Text>
      <ChoiceExercise
        choice={choice}
        order={order}
        selected={selected}
        checked={checked}
        onSelect={onSelect}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.l },
  gap: { textDecorationLine: 'underline' },
});
