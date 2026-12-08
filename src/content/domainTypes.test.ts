import type { Exercise as DomainExercise, SessionLesson } from '@/domain/types.ts';

import { fakeLesson } from './fixtures';
import { LessonSchema, type Exercise } from './schema';

describe('content and domain types', () => {
  it('R15: a parsed lesson fits the domain types (checked by the type checker)', () => {
    const lesson = LessonSchema.parse(fakeLesson());
    const forSession: SessionLesson = lesson;
    const exercise: DomainExercise | undefined = lesson.exercises[0] satisfies Exercise | undefined;
    expect(forSession.exercises).toHaveLength(5);
    expect(exercise?.type).toBe('multiple_choice');
  });
});
