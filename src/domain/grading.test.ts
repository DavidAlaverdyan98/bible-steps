import { correctResponse, grade, type Response } from './grading.ts';
import type { Exercise } from './types.ts';

const mc: Exercise = {
  id: 'x-1-01-e1',
  type: 'multiple_choice',
  prompt: 'P',
  options: ['A', 'B', 'C'],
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
  items: ['first', 'second', 'third'],
  explain: 'E',
};
const gap: Exercise = {
  id: 'x-1-01-e5',
  type: 'fill_gap',
  text: 'A ___.',
  options: ['x', 'y'],
  answer: 0,
  explain: 'E',
};

describe('grade', () => {
  it.each<[string, Exercise, Response, boolean]>([
    ['R15: multiple choice, right option', mc, { type: 'multiple_choice', choice: 1 }, true],
    ['R15: multiple choice, wrong option', mc, { type: 'multiple_choice', choice: 0 }, false],
    ['R15: multiple choice, out of range', mc, { type: 'multiple_choice', choice: 7 }, false],
    ['R15: true/false, right', tf, { type: 'true_false', value: false }, true],
    ['R15: true/false, wrong', tf, { type: 'true_false', value: true }, false],
    [
      'R15: match pairs, every pair right',
      pairs,
      { type: 'match_pairs', rightFor: [0, 1, 2] },
      true,
    ],
    [
      'R15: match pairs, one pair wrong',
      pairs,
      { type: 'match_pairs', rightFor: [0, 2, 1] },
      false,
    ],
    ['R15: match pairs, a pair missing', pairs, { type: 'match_pairs', rightFor: [0, 1] }, false],
    ['R15: order, exact order', order, { type: 'order_events', order: [0, 1, 2] }, true],
    ['R15: order, two swapped', order, { type: 'order_events', order: [1, 0, 2] }, false],
    ['R15: order, an item missing', order, { type: 'order_events', order: [0, 1] }, false],
    ['R15: fill the gap, right', gap, { type: 'fill_gap', choice: 0 }, true],
    ['R15: fill the gap, wrong', gap, { type: 'fill_gap', choice: 1 }, false],
    ['R15: a response for another type is wrong', mc, { type: 'fill_gap', choice: 1 }, false],
  ])('%s', (_name, exercise, response, expected) => {
    expect(grade(exercise, response)).toBe(expected);
  });

  it.each([mc, tf, pairs, order, gap])(
    'R15: the correct response for %# grades as right',
    (exercise) => {
      expect(grade(exercise, correctResponse(exercise))).toBe(true);
    },
  );
});
