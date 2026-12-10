import type { ReviewItem } from '@/domain/review.ts';
import { localDate } from '@/domain/time.ts';
import type { Exercise } from '@/domain/types.ts';

import { planPractice } from './practicePlan';

const item = (exerciseId: string, courseId = 'a'): ReviewItem => ({
  exerciseId,
  courseId,
  lessonId: `${courseId}-1-01`,
  level: 1,
  dueDate: localDate('2027-03-10'),
});
const exercise = (id: string): Exercise => ({
  id,
  type: 'true_false',
  statement: `Fake ${id}`,
  answer: true,
  explain: 'Made up.',
});
const find = (i: ReviewItem) => (i.exerciseId.startsWith('gone') ? null : exercise(i.exerciseId));

describe('planPractice', () => {
  it('R19, D8: takes the first due items up to the session size, in order', () => {
    const due = ['x1', 'x2', 'x3', 'x4'].map((id) => item(id));
    const plan = planPractice(due, 3, 'en', find);
    expect(plan?.lesson.exercises.map((e) => e.id)).toEqual(['x1', 'x2', 'x3']);
    expect(plan?.lesson.estMinutes).toBe(1);
    // R20: the header counts every item due today.
    expect(plan?.dueToday).toBe(4);
  });

  it('skips an item whose exercise is not on this phone and fills up with the next', () => {
    const due = [item('gone-1'), item('x1'), item('x2')];
    expect(planPractice(due, 2, 'en', find)?.lesson.exercises.map((e) => e.id)).toEqual([
      'x1',
      'x2',
    ]);
  });

  it('D64: the session is saved under the course with the most items', () => {
    const due = [item('x1', 'a'), item('x2', 'b'), item('x3', 'b')];
    expect(planPractice(due, 6, 'en', find)?.courseId).toBe('b');
  });

  it('R19: nothing to ask gives no session', () => {
    expect(planPractice([], 6, 'en', find)).toBeNull();
    expect(planPractice([item('gone-1')], 6, 'en', find)).toBeNull();
  });
});
