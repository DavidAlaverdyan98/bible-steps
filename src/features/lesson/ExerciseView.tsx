import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/ui/IconButton';
import { ProgressBar } from '@/ui/ProgressBar';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { choiceOf } from '../exercises/choice';
import { ChoiceExercise } from '../exercises/ChoiceExercise';
import { FeedbackSheet } from './FeedbackSheet';
import type { PlayerStage } from './useLessonPlayer';

export type ExerciseViewProps = {
  stage: Extract<PlayerStage, { name: 'exercise' }>;
  progress: { done: number; total: number };
  onSelect: () => void;
  onCheck: (index: number) => void;
  onContinue: () => void;
  onClose: () => void;
};

/** S07 with the S08 sheet. Give it a new `key` per exercise so the choice resets. */
export function ExerciseView({
  stage,
  progress,
  onSelect,
  onCheck,
  onContinue,
  onClose,
}: ExerciseViewProps) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<number | null>(null);
  const choice = choiceOf(stage.exercise, { true: t('lesson.true'), false: t('lesson.false') });
  const checked = stage.checked !== null;

  return (
    <>
      <Screen
        scroll
        footer={
          <Button
            label={t('common.check')}
            disabled={selected === null || checked}
            onPress={() => {
              if (selected !== null) onCheck(selected);
            }}
            fullWidth
          />
        }
      >
        <View style={styles.topBar}>
          <IconButton icon="close" label={t('lesson.closeLesson')} onPress={onClose} />
          <View style={styles.bar}>
            <ProgressBar done={progress.done} total={progress.total} />
          </View>
        </View>
        <Text variant="prompt" accessibilityRole="header">
          {choice.question}
        </Text>
        <ChoiceExercise
          choice={choice}
          order={stage.order}
          selected={selected}
          checked={checked}
          onSelect={(index) => {
            setSelected(index);
            onSelect();
          }}
        />
      </Screen>
      <FeedbackSheet
        checked={stage.checked}
        rightAnswer={choice.options[choice.correct] ?? ''}
        onContinue={onContinue}
      />
    </>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  bar: { flex: 1 },
});
