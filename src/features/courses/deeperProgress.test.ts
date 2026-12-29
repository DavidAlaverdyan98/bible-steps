import { act, renderHook } from '@testing-library/react-native';

import { bundledLessons } from '@/content/generated/bundled';
import { LessonSchema } from '@/content/schema';
import { memoryKeyValue } from '@/data/keyValue';
import { correctResponse } from '@/domain/grading.ts';
import { judgeResult } from '@/domain/serverChecks.ts';
import { useAccount } from '@/state/account';
import { createProgressStore, useProgress } from '@/state/progress';
import { hydrated } from '@/state/testing';
import { useNextLesson } from '@/state/selectors';

import { catalogRows } from '../../../scripts/catalog';
import { quietMoments } from '../lesson/testing';
import { useLessonPlayer } from '../lesson/useLessonPlayer';

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development' },
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

it.each([
  { published: true, next: 'db-1-02', flags: ['too_fast'] },
  { published: false, next: 'db-1-01', flags: ['unknown_lesson'] },
])(
  'R5, D46: finish, switch courses, sync and reopen Deeper Bible (published: $published)',
  async ({ published, next, flags }) => {
    useProgress.getState().resetAll();
    useAccount.getState().signedIn('user-1', null, 'none');
    const path = await renderHook((id: string) => useNextLesson(id), {
      initialProps: 'deeper-bible',
    });
    const entry = path.result.current;
    if (!entry) throw new Error('Missing lesson');
    expect(entry.lesson.id).toBe('db-1-01');
    const { result } = await renderHook(() => useLessonPlayer(entry, { moments: quietMoments }));
    await act(() => {
      result.current.start();
      for (const exercise of entry.lesson.exercises) {
        result.current.check(correctResponse(exercise));
        result.current.proceed();
      }
    });
    expect(result.current.stage.name).toBe('complete');
    expect(path.result.current?.lesson.id).toBe('db-1-02');
    await path.rerender('simple-bible');
    expect(path.result.current?.lesson.id).toBe('sb-1-01');
    await path.rerender('deeper-bible');
    expect(path.result.current?.lesson.id).toBe('db-1-02');
    await path.unmount();

    const [saved] = useProgress.getState().results;
    if (!saved) throw new Error('Missing result');
    expect(saved).toMatchObject({ courseId: 'deeper-bible', lessonId: 'db-1-01' });
    // D46: compare the actual dev catalog with the same catalog before Deeper Bible shipped.
    const built = catalogRows(
      bundledLessons.map((l) => LessonSchema.parse(l)),
      'dev',
    );
    if (!built.ok) throw new Error('Invalid catalog');
    expect(
      built.rows.filter((r) => r.course_id === 'deeper-bible').map((r) => r.lesson_id),
    ).toEqual(expect.arrayContaining(['db-1-01', 'db-1-02', 'db-1-03', 'db-1-04', 'db-1-05']));
    const reply = judgeResult(saved, {
      now: saved.finishedAt,
      timeZone: 'UTC',
      completedLessonIds: new Set(),
      marks: new Map(),
      people: [],
      recentAccepted: [],
      catalog: built.rows
        .filter((r) => published || r.course_id !== 'deeper-bible')
        .map((r) => ({
          courseId: r.course_id,
          lessonId: r.lesson_id,
          level: r.level,
          position: r.position,
          exerciseCount: r.exercise_count,
          estMinutes: r.est_minutes,
        })),
    });
    if (!reply.ok) throw new Error('Invalid context');
    // Restart from the persisted result before applying the server verdict.
    const kv = memoryKeyValue();
    const first = createProgressStore(kv);
    await hydrated(first);
    first.getState().addResult(saved);
    const restarted = createProgressStore(kv);
    await hydrated(restarted);
    expect(restarted.getState().results).toEqual([saved]);
    restarted.getState().applyVerdicts([{ clientResultId: saved.clientResultId, ...reply.value }]);
    const { results, rejected } = restarted.getState();
    useProgress.setState({ results, rejected });
    const reopened = await renderHook(() => useNextLesson('deeper-bible'));
    // D11: even a fast run keeps the unlock. A catalog rejection leaves only the D61 note.
    expect(reply.value.flags).toEqual(flags);
    expect(reopened.result.current?.lesson.id).toBe(next);
    expect(rejected).toEqual(
      published ? [] : [{ lessonId: saved.lessonId, localDate: saved.localDate, flags }],
    );
  },
);
