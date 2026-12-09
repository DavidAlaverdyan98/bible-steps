import { grade } from '@/domain/grading.ts';
import type { Exercise } from '@/domain/types.ts';

import { choiceOf, isChoice, optionState, responseFor } from './choice';

const labels = { true: 'True', false: 'False' };
const mc: Exercise = {
  id: 'fc-1-01-e1',
  type: 'multiple_choice',
  prompt: 'Fake prompt?',
  options: ['Alpha', 'Beta', 'Gamma'],
  answer: 1,
  explain: 'E',
};
const tf: Exercise = {
  id: 'fc-1-01-e2',
  type: 'true_false',
  statement: 'Fake statement.',
  answer: false,
  explain: 'E',
};
const gap: Exercise = {
  id: 'fc-1-01-e4',
  type: 'fill_gap',
  text: 'The sky is ___ today.',
  options: ['green', 'blue'],
  answer: 1,
  explain: 'E',
};
const order: Exercise = {
  id: 'fc-1-01-e3',
  type: 'order_events',
  prompt: 'P',
  items: ['a', 'b', 'c'],
  explain: 'E',
};

describe('choice exercises', () => {
  it('R15: multiple choice, true/false and fill the gap are picked from a list of options', () => {
    expect([mc, tf, gap, order].map(isChoice)).toEqual([true, true, true, false]);
  });

  it('R15, D33: fill the gap offers its word bank; the response grades by file index', () => {
    expect(choiceOf(gap, labels)).toEqual({
      question: 'The sky is ___ today.',
      options: ['green', 'blue'],
      correct: 1,
    });
    expect(grade(gap, responseFor(gap, 1))).toBe(true);
    expect(grade(gap, responseFor(gap, 0))).toBe(false);
  });

  it('R15: a multiple-choice question with its options and answer', () => {
    expect(choiceOf(mc, labels)).toEqual({
      question: 'Fake prompt?',
      options: ['Alpha', 'Beta', 'Gamma'],
      correct: 1,
    });
  });

  it('R15: true/false offers True then False', () => {
    expect(choiceOf(tf, labels)).toEqual({
      question: 'Fake statement.',
      options: ['True', 'False'],
      correct: 1,
    });
  });

  it('R15: the response grades as the domain expects', () => {
    expect(grade(mc, responseFor(mc, 1))).toBe(true);
    expect(grade(mc, responseFor(mc, 0))).toBe(false);
    expect(grade(tf, responseFor(tf, 1))).toBe(true); // False is right
    expect(grade(tf, responseFor(tf, 0))).toBe(false);
  });

  it('R16: option states before and after Check', () => {
    expect(
      [0, 1, 2].map((i) => optionState(i, { selected: 2, correct: 1, checked: false })),
    ).toEqual(['idle', 'idle', 'selected']);
    expect(
      [0, 1, 2].map((i) => optionState(i, { selected: 2, correct: 1, checked: true })),
    ).toEqual(['idle', 'answer', 'wrong']);
    expect(
      [0, 1, 2].map((i) => optionState(i, { selected: 1, correct: 1, checked: true })),
    ).toEqual(['idle', 'correct', 'idle']);
  });
});
