import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Response } from '@/domain/grading.ts';
import { afterPaint, speed } from '@/lib/speed';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { ProgressBar } from '@/ui/ProgressBar';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

import { questionOf, rightAnswerText } from '../exercises/answers';
import { choiceOf, isChoice, responseFor } from '../exercises/choice';
import { ChoiceExercise } from '../exercises/ChoiceExercise';
import { FillGapExercise } from '../exercises/FillGapExercise';
import { MatchPairsExercise } from '../exercises/MatchPairsExercise';
import { OrderEventsExercise } from '../exercises/OrderEventsExercise';
import { FeedbackSheet } from './FeedbackSheet';
import type { PlayerStage } from './useLessonPlayer';

export type ExerciseViewProps = {
  stage: Extract<PlayerStage, { name: 'exercise' }>;
  progress: { done: number; total: number };
  onSelect: () => void;
  onMismatch: () => void;
  onCheck: (response: Response) => void;
  onContinue: () => void;
  onClose: () => void;
  /** Above the question: Practice's hero line and "Practice · 12 due today" (S15). */
  header?: ReactNode;
  /** The × button's label; "Close the lesson" when not given. */
  closeLabel?: string;
};

/** S07 with the S08 sheet, for all five types (R15). Give it a new `key` per exercise. */
export function ExerciseView({
  stage,
  progress,
  onSelect,
  onMismatch,
  onCheck,
  onContinue,
  onClose,
  header,
  closeLabel,
}: ExerciseViewProps) {
  const { t } = useTranslation();
  const { exercise, order } = stage;
  // Pick-one types keep the chosen option; match and order report their whole answer.
  const [selected, setSelected] = useState<number | null>(null);
  const [built, setBuilt] = useState<Response | null>(null);
  const checked = stage.checked !== null;
  const labels = { true: t('lesson.true'), false: t('lesson.false'), fillGap: t('lesson.fillGap') };
  const response = isChoice(exercise)
    ? selected === null
      ? null
      : responseFor(exercise, selected)
    : built;
  const choose = (index: number) => {
    setSelected(index);
    onSelect();
  };
  // D70: Continue → this exercise on screen (each exercise is a new ExerciseView).
  useEffect(() => afterPaint(() => speed.exerciseShown()), []);
  const next = () => {
    speed.continuePressed();
    onContinue();
  };

  const body = () => {
    switch (exercise.type) {
      case 'multiple_choice':
      case 'true_false':
        return (
          <ChoiceExercise
            choice={choiceOf(exercise, labels)}
            order={order}
            selected={selected}
            checked={checked}
            onSelect={choose}
          />
        );
      case 'fill_gap':
        return (
          <FillGapExercise
            exercise={exercise}
            order={order}
            selected={selected}
            checked={checked}
            onSelect={choose}
          />
        );
      case 'match_pairs':
        return (
          <MatchPairsExercise
            exercise={exercise}
            order={order}
            checked={checked}
            onAnswer={setBuilt}
            onSelect={onSelect}
            onMismatch={onMismatch}
          />
        );
      case 'order_events':
        return (
          <OrderEventsExercise
            exercise={exercise}
            order={order}
            checked={checked}
            onAnswer={setBuilt}
            onSelect={onSelect}
          />
        );
    }
  };

  return (
    <>
      <Screen
        scroll
        footer={
          <Button
            label={t('common.check')}
            disabled={response === null || checked}
            onPress={() => {
              if (response !== null) onCheck(response);
            }}
            fullWidth
          />
        }
      >
        <View style={styles.topBar}>
          <IconButton
            icon="close"
            label={closeLabel ?? t('lesson.closeLesson')}
            onPress={onClose}
          />
          <View style={styles.bar}>
            <ProgressBar done={progress.done} total={progress.total} />
          </View>
        </View>
        {header}
        <Text variant="prompt" accessibilityRole="header">
          {questionOf(exercise, labels)}
        </Text>
        {body()}
      </Screen>
      <FeedbackSheet
        checked={stage.checked}
        rightAnswer={rightAnswerText(exercise, labels)}
        onContinue={next}
      />
    </>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  bar: { flex: 1 },
});
