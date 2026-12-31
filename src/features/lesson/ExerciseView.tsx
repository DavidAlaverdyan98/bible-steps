import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Response } from '@/domain/grading.ts';
import { afterPaint, speed } from '@/lib/speed';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { PopIn } from '@/ui/PopIn';
import { ProgressBar } from '@/ui/ProgressBar';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing, type CourseColorId } from '@/ui/tokens';

import { questionOf, rightAnswerText, yourAnswerText } from '../exercises/answers';
import { choiceOf, isChoice, responseFor } from '../exercises/choice';
import { ChoiceExercise } from '../exercises/ChoiceExercise';
import { FillGapExercise } from '../exercises/FillGapExercise';
import { MatchPairsExercise } from '../exercises/MatchPairsExercise';
import { OrderEventsExercise } from '../exercises/OrderEventsExercise';
import { FeedbackSheet } from './FeedbackSheet';
import { useReveal } from './useReveal';
import type { PlayerStage } from './useLessonPlayer';

export type ExerciseViewProps = {
  stage: Extract<PlayerStage, { name: 'exercise' }>;
  progress: { done: number; total: number };
  courseId?: CourseColorId;
  onSelect: (cue?: 'match' | 'place') => void;
  onMismatch: () => void;
  onCheck: (response: Response) => void;
  onContinue: () => void;
  onClose: () => void;
  /** Above the question: Practice's hero line and "Practice · 12 due today" (S15). */
  header?: ReactNode;
  /** The × button's label; "Close the lesson" when not given. */
  closeLabel?: string;
};

/** D38: the "Three in a row!" banner above the bar after three right answers in a row. */
const IN_A_ROW = 3;

/** S07 with the S08 sheet, for all five types (R15). Give it a new `key` per exercise. */
export function ExerciseView({
  stage,
  progress,
  courseId,
  onSelect,
  onMismatch,
  onCheck,
  onContinue,
  onClose,
  header,
  closeLabel,
}: ExerciseViewProps) {
  const { t } = useTranslation();
  const { colors, road } = useTheme();
  const { exercise, order } = stage;
  // Pick-one types keep the chosen option; match and order report their whole answer.
  const [selected, setSelected] = useState<number | null>(null);
  const [built, setBuilt] = useState<Response | null>(null);
  const checked = stage.checked !== null;
  const reveal = useReveal(checked);
  const threeInARow =
    stage.checked?.feedback.correct === true && stage.checked.feedback.rightInARow === IN_A_ROW;
  const labels = { true: t('lesson.true'), false: t('lesson.false'), fillGap: t('lesson.fillGap') };
  const response = isChoice(exercise)
    ? selected === null
      ? null
      : responseFor(exercise, selected)
    : built;
  const choose = (index: number) => {
    setSelected(index);
    onSelect(exercise.type === 'fill_gap' ? 'place' : undefined);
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
            markAnswer={reveal.markAnswer}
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
            markAnswer={reveal.markAnswer}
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
            markAnswer={reveal.markAnswer}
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
            markAnswer={reveal.markAnswer}
          />
        );
    }
  };

  return (
    <>
      <Screen
        scroll
        scrollRef={reveal.scrollRef}
        onScroll={reveal.onScroll}
        background={road.sky}
        footer={
          <Button
            label={t('common.check')}
            pressSound={false}
            disabled={response === null || checked}
            onPress={() => {
              if (response !== null) onCheck(response);
            }}
            fullWidth
          />
        }
      >
        {threeInARow ? (
          <PopIn>
            <View
              style={[
                styles.banner,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.streak },
              ]}
            >
              <Ionicons
                name="flame"
                size={sizes.icon}
                color={colors.streak}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
              <Text variant="label" color="streakText">
                {t('lesson.threeInARow')}
              </Text>
            </View>
          </PopIn>
        ) : null}
        <View style={styles.topBar}>
          <IconButton
            icon="close"
            label={closeLabel ?? t('lesson.closeLesson')}
            onPress={onClose}
            disabled={checked}
          />
          <View style={styles.bar}>
            <ProgressBar done={progress.done} total={progress.total} courseId={courseId} />
          </View>
        </View>
        {header}
        <Text variant="prompt" accessibilityRole="header">
          {questionOf(exercise, labels)}
        </Text>
        {body()}
        {/* S08: room to scroll the last answers above the sheet. */}
        {reveal.room > 0 ? <View style={{ height: reveal.room }} /> : null}
      </Screen>
      <FeedbackSheet
        checked={stage.checked}
        rightAnswer={rightAnswerText(exercise, labels)}
        yourAnswer={
          !reveal.fits && response !== null ? yourAnswerText(exercise, response, labels) : null
        }
        onCover={reveal.onCover}
        onContinue={next}
      />
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: spacing.xs,
    borderWidth: borderWidth.thin,
    borderRadius: radius.round,
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.xs,
  },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  bar: { flex: 1 },
});
