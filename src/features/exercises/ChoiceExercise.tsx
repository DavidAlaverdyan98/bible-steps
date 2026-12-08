import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { OptionCard } from '@/ui/OptionCard';
import { spacing } from '@/ui/tokens';

import { optionState, type Choice } from './choice';

export type ChoiceExerciseProps = {
  choice: Choice;
  /** Lesson-file indices in the order shown (D33). */
  order: number[];
  selected: number | null;
  checked: boolean;
  onSelect: (index: number) => void;
};

/** Multiple choice and true/false: option cards in a radio group (S07). */
export function ChoiceExercise({
  choice,
  order,
  selected,
  checked,
  onSelect,
}: ChoiceExerciseProps) {
  const { t } = useTranslation();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('lesson.options')}
      style={styles.list}
    >
      {order.map((index, i) => (
        <OptionCard
          key={index}
          text={choice.options[index] ?? ''}
          position={i + 1}
          total={order.length}
          state={optionState(index, { selected, correct: choice.correct, checked })}
          onPress={() => onSelect(index)}
          disabled={checked}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.m } });
