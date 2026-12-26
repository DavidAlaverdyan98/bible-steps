import { renderHook } from '@testing-library/react-native';

import { useProgress } from '@/state/progress';
import { fakeResult } from '@/state/testing';

import { useLessonEntry } from './useLessonEntry';

// The bundled lessons are drafts, shown in development builds (D27).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

async function entryFor(lessonId: string) {
  const { result } = await renderHook(() => useLessonEntry(lessonId));
  return result.current;
}

function finished(...lessonIds: string[]) {
  useProgress.setState({
    results: lessonIds.map((lessonId, i) => fakeResult({ clientResultId: `id-${i}`, lessonId })),
  });
}

describe('useLessonEntry', () => {
  beforeEach(() => useProgress.setState({ results: [] }));

  it('R4: the first lesson opens for a new user', async () => {
    const entry = await entryFor('sb-1-01');
    expect(entry.ok && entry.value.lesson.id).toBe('sb-1-01');
  });

  it("R4: a locked lesson can't be opened by its route", async () => {
    const entry = await entryFor('sb-1-05');
    expect(entry).toEqual({ ok: false, error: { kind: 'locked-lesson', lessonId: 'sb-1-05' } });
  });

  it('R4, D9: the current lesson and a finished one both open', async () => {
    finished('sb-1-01');
    expect((await entryFor('sb-1-02')).ok).toBe(true);
    expect((await entryFor('sb-1-01')).ok).toBe(true);
  });

  it('D95: with "Show all levels" on, a locked lesson opens in test mode', async () => {
    const { result } = await renderHook(() => useLessonEntry('sb-1-05', true));
    const entry = result.current;
    expect(entry.ok && [entry.value.lesson.id, entry.value.testMode]).toEqual(['sb-1-05', true]);
  });

  it('D95: an unlocked lesson is never in test mode, with the switch on or off', async () => {
    for (const allowLocked of [false, true]) {
      const { result } = await renderHook(() => useLessonEntry('sb-1-01', allowLocked));
      expect(result.current.ok && result.current.value.testMode).toBe(false);
    }
  });

  it('an unknown lesson is still an error', async () => {
    const entry = await entryFor('nope');
    expect(entry).toEqual({ ok: false, error: { kind: 'unknown-lesson', lessonId: 'nope' } });
  });
});
