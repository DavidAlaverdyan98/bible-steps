import type { Exercise } from '@/domain/types.ts';

import type { Response } from '@/domain/grading.ts';

import { gapParts, questionOf, rightAnswerText, yourAnswerText } from './answers';

const labels = { true: 'True', false: 'False', fillGap: 'Fill the gap' };
const base = { id: 'fc-1-01-e1', explain: 'E' };
const exercises: Exercise[] = [
  { ...base, type: 'multiple_choice', prompt: 'Pick one?', options: ['A', 'B'], answer: 1 },
  { ...base, type: 'true_false', statement: 'A made-up statement.', answer: false },
  {
    ...base,
    type: 'match_pairs',
    prompt: 'Match them.',
    pairs: [
      { left: 'Ant', right: 'Small' },
      { left: 'Bear', right: 'Big' },
    ],
  },
  { ...base, type: 'order_events', prompt: 'Order them.', items: ['First', 'Second'] },
  {
    ...base,
    type: 'fill_gap',
    text: 'The sky is ___ today.',
    options: ['green', 'blue'],
    answer: 1,
  },
];

describe('exercise texts', () => {
  it('R15, D26: the right answer of each of the five types, as shown after a wrong answer', () => {
    expect(exercises.map((e) => rightAnswerText(e, labels))).toEqual([
      'B',
      'False',
      'Ant: Small; Bear: Big',
      '1. First; 2. Second',
      'The sky is blue today.',
    ]);
  });

  it('S08: the answer given, in the same words, for each of the five types', () => {
    const given: Response[] = [
      { type: 'multiple_choice', choice: 0 },
      { type: 'true_false', value: true },
      { type: 'match_pairs', rightFor: [1, 0] },
      { type: 'order_events', order: [1, 0] },
      { type: 'fill_gap', choice: 0 },
    ];
    expect(exercises.map((e, i) => yourAnswerText(e, given[i]!, labels))).toEqual([
      'A',
      'True',
      'Ant: Big; Bear: Small',
      '1. Second; 2. First',
      'The sky is green today.',
    ]);
    expect(yourAnswerText(exercises[0]!, { type: 'true_false', value: true }, labels)).toBe('');
  });

  it('R15: the question at the top of each type; fill the gap asks to fill it', () => {
    expect(exercises.map((e) => questionOf(e, labels))).toEqual([
      'Pick one?',
      'A made-up statement.',
      'Match them.',
      'Order them.',
      'Fill the gap',
    ]);
  });

  it('R15: the sentence around the gap', () => {
    expect(gapParts('The sky is ___ today.')).toEqual(['The sky is ', ' today.']);
    expect(gapParts('___ at the start')).toEqual(['', ' at the start']);
  });
});
