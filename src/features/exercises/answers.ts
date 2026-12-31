import type { Response } from '@/domain/grading.ts';
import type { Exercise } from '@/domain/types.ts';

/* The texts around an exercise of any of the five types (R15). */

export type ExerciseLabels = { true: string; false: string; fillGap: string };

/** The gap in a fill-the-gap sentence (docs/content-format.md). */
export const GAP = '___';

/** The heading of the exercise: its prompt or statement; fill the gap asks to fill it. */
export function questionOf(exercise: Exercise, labels: ExerciseLabels): string {
  switch (exercise.type) {
    case 'true_false':
      return exercise.statement;
    case 'fill_gap':
      return labels.fillGap;
    default:
      return exercise.prompt;
  }
}

/** The text before and after the gap. */
export function gapParts(text: string): [string, string] {
  const at = text.indexOf(GAP);
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + GAP.length)];
}

/** The right answer in words, shown and read out after a wrong answer (D26). */
export function rightAnswerText(exercise: Exercise, labels: ExerciseLabels): string {
  switch (exercise.type) {
    case 'multiple_choice':
      return exercise.options[exercise.answer] ?? '';
    case 'true_false':
      return exercise.answer ? labels.true : labels.false;
    case 'match_pairs':
      return exercise.pairs.map((p) => `${p.left}: ${p.right}`).join('; ');
    case 'order_events':
      return exercise.items.map((item, i) => `${i + 1}. ${item}`).join('; ');
    case 'fill_gap': {
      const [before, after] = gapParts(exercise.text);
      return `${before}${exercise.options[exercise.answer] ?? ''}${after}`;
    }
  }
}

/**
 * S08: the answer given, in the same words as the right answer, for the sheet when the exercise
 * can't show both above it (small phone, large text). Match pairs: each item's first try (D26).
 */
export function yourAnswerText(
  exercise: Exercise,
  response: Response,
  labels: ExerciseLabels,
): string {
  if (exercise.type === 'multiple_choice' && response.type === 'multiple_choice') {
    return exercise.options[response.choice] ?? '';
  }
  if (exercise.type === 'true_false' && response.type === 'true_false') {
    return response.value ? labels.true : labels.false;
  }
  if (exercise.type === 'match_pairs' && response.type === 'match_pairs') {
    return exercise.pairs
      .map((p, i) => `${p.left}: ${exercise.pairs[response.rightFor[i] ?? i]?.right ?? ''}`)
      .join('; ');
  }
  if (exercise.type === 'order_events' && response.type === 'order_events') {
    return response.order.map((item, i) => `${i + 1}. ${exercise.items[item] ?? ''}`).join('; ');
  }
  if (exercise.type === 'fill_gap' && response.type === 'fill_gap') {
    const [before, after] = gapParts(exercise.text);
    return `${before}${exercise.options[response.choice] ?? ''}${after}`;
  }
  return '';
}
