import { localDate } from '@/domain/time.ts';
import type { SessionResult } from '@/domain/types.ts';

/** A finished lesson for tests; override any field. */
export function fakeResult(overrides: Partial<SessionResult> = {}): SessionResult {
  return {
    clientResultId: '3b2c7a8e-0000-4000-8000-000000000001',
    kind: 'lesson',
    courseId: 'simple-bible',
    lessonId: 'sb-1-01',
    lang: 'en',
    startedAt: '2027-01-11T08:00:00.000Z',
    finishedAt: '2027-01-11T08:04:00.000Z',
    timeZone: 'Asia/Yerevan',
    localDate: localDate('2027-01-11'),
    estMinutes: 4,
    exerciseCount: 6,
    mistakes: 1,
    wrongExerciseIds: ['sb-1-01-e2'],
    isRepeat: false,
    sync: 'local',
    ...overrides,
  };
}

/** Waits until a store has loaded what was saved. */
export function hydrated(store: {
  persist: { hasHydrated(): boolean; onFinishHydration(fn: () => void): () => void };
}) {
  return new Promise<void>((resolve) => {
    if (store.persist.hasHydrated()) return resolve();
    const stop = store.persist.onFinishHydration(() => {
      stop();
      resolve();
    });
  });
}
