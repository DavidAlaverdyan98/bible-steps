import * as fc from 'fast-check';

import { displayOrder } from './shuffle.ts';
import type { Exercise } from './types.ts';

const mc: Exercise = {
  id: 'x-1-01-e1',
  type: 'multiple_choice',
  prompt: 'P',
  options: ['A', 'B', 'C', 'D'],
  answer: 1,
  explain: 'E',
};
const tf: Exercise = {
  id: 'x-1-01-e2',
  type: 'true_false',
  statement: 'S',
  answer: false,
  explain: 'E',
};
const pairs: Exercise = {
  id: 'x-1-01-e3',
  type: 'match_pairs',
  prompt: 'P',
  explain: 'E',
  pairs: [
    { left: 'a', right: '1' },
    { left: 'b', right: '2' },
    { left: 'c', right: '3' },
  ],
};
const order: Exercise = {
  id: 'x-1-01-e4',
  type: 'order_events',
  prompt: 'P',
  items: ['one', 'two', 'three', 'four'],
  explain: 'E',
};
const gap: Exercise = {
  id: 'x-1-01-e5',
  type: 'fill_gap',
  text: 'A ___.',
  options: ['x', 'y', 'z'],
  answer: 0,
  explain: 'E',
};

/** A repeatable random function from a list of values. */
const sequence = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
};
const sorted = (xs: readonly number[]) => [...xs].sort((a, b) => a - b);

describe('displayOrder', () => {
  it('D33: multiple-choice options are shuffled with the injected random function', () => {
    expect(displayOrder(mc, sequence([0]))).toEqual([0, 1, 2, 3]); // always draws the first left
    expect(displayOrder(mc, sequence([0.99]))).toEqual([3, 2, 1, 0]); // always draws the last left
    expect(displayOrder(mc, sequence([0.3, 0.6, 0.1]))).toEqual(
      displayOrder(mc, sequence([0.3, 0.6, 0.1])),
    );
  });

  it('D33: fill-the-gap options are shuffled too', () => {
    expect(sorted(displayOrder(gap, sequence([0.5])))).toEqual([0, 1, 2]);
  });

  it('D33: true/false always shows True, then False', () => {
    expect(displayOrder(tf, sequence([0]))).toEqual([0, 1]);
  });

  it('D33: match pairs shuffle the right-hand column', () => {
    expect(sorted(displayOrder(pairs, sequence([0.2])))).toEqual([0, 1, 2]);
  });

  it('D33: events are never shown already in the right order', () => {
    // A random function that keeps everything in place would give the right order: it is rotated.
    expect(displayOrder(order, sequence([0]))).toEqual([1, 2, 3, 0]);
  });

  it('D33: a single event stays as it is', () => {
    const one: Exercise = { ...order, items: ['only'] } as Exercise;
    expect(displayOrder(one, sequence([0.5]))).toEqual([0]);
  });

  it('survives a random function that returns exactly 1', () => {
    expect(sorted(displayOrder(mc, () => 1))).toEqual([0, 1, 2, 3]);
  });

  it('D33: property: always a permutation; events never in order', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 1, maxLength: 20 }),
        (values) => {
          for (const exercise of [mc, pairs, order, gap]) {
            const shown = displayOrder(exercise, sequence(values));
            expect(sorted(shown)).toEqual(shown.map((_, i) => i));
            if (exercise.type === 'order_events') expect(shown).not.toEqual([0, 1, 2, 3]);
          }
        },
      ),
    );
  });

  it('D33: property: 3 to 6 events are never shown in order', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 3, max: 6 }),
        fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 1, maxLength: 20 }),
        (count, values) => {
          const items = Array.from({ length: count }, (_, i) => `Event ${i + 1}`);
          const shown = displayOrder({ ...order, items } as Exercise, sequence(values));
          expect(sorted(shown)).toEqual(items.map((_, i) => i));
          expect(shown).not.toEqual(items.map((_, i) => i));
        },
      ),
    );
  });
});
