// GENERATED – do not edit. Copied from src/domain/grading.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import type { Exercise } from './types.ts';

/* Grading (R15). Responses use the indices of the lesson file, never the shuffled display order
   (D33): the screen translates what was tapped back to file indices. */

export type Response =
  | { type: 'multiple_choice'; choice: number }
  | { type: 'true_false'; value: boolean }
  /** rightFor[i] = the index of the right-hand item matched to left-hand item i. */
  | { type: 'match_pairs'; rightFor: readonly number[] }
  /** The item indices in the order the user put them. */
  | { type: 'order_events'; order: readonly number[] }
  | { type: 'fill_gap'; choice: number };

const isIdentity = (values: readonly number[], length: number) =>
  values.length === length && values.every((v, i) => v === i);

/** Right or wrong. Match pairs: every pair right. Order: the exact order. Others: equality. */
export function grade(exercise: Exercise, response: Response): boolean {
  switch (exercise.type) {
    case 'multiple_choice':
    case 'fill_gap':
      return response.type === exercise.type && response.choice === exercise.answer;
    case 'true_false':
      return response.type === 'true_false' && response.value === exercise.answer;
    case 'match_pairs':
      return (
        response.type === 'match_pairs' && isIdentity(response.rightFor, exercise.pairs.length)
      );
    case 'order_events':
      return response.type === 'order_events' && isIdentity(response.order, exercise.items.length);
  }
}

/** The right answer, shown after a wrong one. */
export function correctResponse(exercise: Exercise): Response {
  const indices = (n: number) => Array.from({ length: n }, (_, i) => i);
  switch (exercise.type) {
    case 'multiple_choice':
    case 'fill_gap':
      return { type: exercise.type, choice: exercise.answer };
    case 'true_false':
      return { type: 'true_false', value: exercise.answer };
    case 'match_pairs':
      return { type: 'match_pairs', rightFor: indices(exercise.pairs.length) };
    case 'order_events':
      return { type: 'order_events', order: indices(exercise.items.length) };
  }
}
