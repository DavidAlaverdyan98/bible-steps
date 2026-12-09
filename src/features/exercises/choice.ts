import type { Response } from '@/domain/grading.ts';
import type { Exercise, FillGap, MultipleChoice, TrueFalse } from '@/domain/types.ts';
import type { OptionState } from '@/ui/OptionCard';

/* The "pick one" types: multiple choice, true/false and fill the gap's word bank (R15). */

export type ChoiceType = MultipleChoice | TrueFalse | FillGap;

export function isChoice(exercise: Exercise): exercise is ChoiceType {
  return (
    exercise.type === 'multiple_choice' ||
    exercise.type === 'true_false' ||
    exercise.type === 'fill_gap'
  );
}

/** Option texts by lesson-file index (true/false: True = 0, False = 1) and the right index. */
export type Choice = { question: string; options: string[]; correct: number };

export function choiceOf(exercise: ChoiceType, labels: { true: string; false: string }): Choice {
  switch (exercise.type) {
    case 'multiple_choice':
      return {
        question: exercise.prompt,
        options: [...exercise.options],
        correct: exercise.answer,
      };
    case 'fill_gap':
      return { question: exercise.text, options: [...exercise.options], correct: exercise.answer };
    case 'true_false':
      return {
        question: exercise.statement,
        options: [labels.true, labels.false],
        correct: exercise.answer ? 0 : 1,
      };
  }
}

/** What the domain grades, from the lesson-file index the user picked. */
export function responseFor(exercise: ChoiceType, index: number): Response {
  switch (exercise.type) {
    case 'multiple_choice':
    case 'fill_gap':
      return { type: exercise.type, choice: index };
    case 'true_false':
      return { type: 'true_false', value: index === 0 };
  }
}

/** How one option looks: chosen before Check; right, wrong or "the answer" after it. */
export function optionState(
  index: number,
  { selected, correct, checked }: { selected: number | null; correct: number; checked: boolean },
): OptionState {
  if (!checked) return index === selected ? 'selected' : 'idle';
  if (index === selected) return index === correct ? 'correct' : 'wrong';
  return index === correct ? 'answer' : 'idle';
}
