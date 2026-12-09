import { grade } from '@/domain/grading.ts';
import type { OrderEvents } from '@/domain/types.ts';

import { orderResponse, place, placedState, takeBack } from './orderEvents';

const exercise: OrderEvents = {
  id: 'fc-1-01-e2',
  type: 'order_events',
  prompt: 'Put the made-up steps in order.',
  items: ['Wake up', 'Eat breakfast', 'Go to work'],
  explain: 'E',
};

describe('put events in order', () => {
  it('R15: tapping items in the right order is graded right', () => {
    const placed = [0, 1, 2].reduce<readonly number[]>((p, i) => place(p, i), []);
    const response = orderResponse(placed, 3);
    expect(response).toEqual({ type: 'order_events', order: [0, 1, 2] });
    expect(response && grade(exercise, response)).toBe(true);
  });

  it('R15: a wrong order is graded wrong; each placed item shows right or wrong after Check', () => {
    const placed = [1, 0, 2];
    const response = orderResponse(placed, 3);
    expect(response && grade(exercise, response)).toBe(false);
    expect(placed.map((item, position) => placedState(item, position, true))).toEqual([
      'wrong',
      'wrong',
      'correct',
    ]);
    expect(placedState(1, 0, false)).toBe('idle');
  });

  it('R15: a placed item can be taken back; no answer until all are placed', () => {
    const placed = place(place([], 2), 0);
    expect(place(placed, 2)).toBe(placed);
    expect(takeBack(placed, 2)).toEqual([0]);
    expect(orderResponse(placed, 3)).toBeNull();
  });
});
