import type { Response } from '@/domain/grading.ts';
import type { Exercise, MultipleChoice, TrueFalse } from '@/domain/types.ts';
import type { OptionState } from '@/ui/OptionCard';

/* Step 1 plays the two "pick one" types. Match pairs, order and fill the gap arrive in Step 3. */

export type PlayableExercise = MultipleChoice | TrueFalse;

export function isPlayable(exercise: Exercise): exercise is PlayableExercise {
  return exercise.type === 'multiple_choice' || exercise.type === 'true_false';
}

/** Option texts by lesson-file index (true/false: True = 0, False = 1) and the right index. */
export type Choice = { question: string; options: string[]; correct: number };

export function choiceOf(
  exercise: PlayableExercise,
  labels: { true: string; false: string },
): Choice {
  return exercise.type === 'multiple_choice'
    ? { question: exercise.prompt, options: [...exercise.options], correct: exercise.answer }
    : {
        question: exercise.statement,
        options: [labels.true, labels.false],
        correct: exercise.answer ? 0 : 1,
      };
}

/** What the domain grades, from the lesson-file index the user picked. */
export function responseFor(exercise: PlayableExercise, index: number): Response {
  return exercise.type === 'multiple_choice'
    ? { type: 'multiple_choice', choice: index }
    : { type: 'true_false', value: index === 0 };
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
