// GENERATED – do not edit. Copied from src/domain/shuffle.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import type { Exercise } from './types.ts';

/** Returns a number in [0, 1). Injected, so tests are repeatable (D33). */
export type Random = () => number;

/** A shuffled list of 0…n-1: each step draws one of the indices still left. */
function permutation(n: number, random: Random): number[] {
  const pool = Array.from({ length: n }, (_, i) => i);
  const order: number[] = [];
  while (pool.length > 0) {
    const j = Math.min(pool.length - 1, Math.floor(random() * pool.length));
    order.push(...pool.splice(j, 1));
  }
  return order;
}

/**
 * The order to show an exercise's choices in, as indices into the lesson file (D33):
 * multiple-choice and fill-the-gap options, the right-hand column of match pairs, or the events to
 * put in order (never already in order). True/false is always [True, False] = [0, 1].
 */
export function displayOrder(exercise: Exercise, random: Random): number[] {
  switch (exercise.type) {
    case 'true_false':
      return [0, 1];
    case 'multiple_choice':
    case 'fill_gap':
      return permutation(exercise.options.length, random);
    case 'match_pairs':
      return permutation(exercise.pairs.length, random);
    case 'order_events': {
      const order = permutation(exercise.items.length, random);
      const inOrder = order.every((v, i) => v === i);
      // Rotate by one so the answer is never shown first (docs/content-format.md).
      return inOrder ? [...order.slice(1), ...order.slice(0, 1)] : order;
    }
  }
}
