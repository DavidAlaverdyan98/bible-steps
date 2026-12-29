import { memoryKeyValue } from '@/data/keyValue';
import { localDate } from '@/domain/time.ts';
import { lessonStates } from '@/domain/unlock.ts';

import { createServerStore, SERVER_VERSION } from './server';
import { fakeServerState, hydrated } from './testing';

async function open(kv = memoryKeyValue()) {
  const store = createServerStore(kv);
  await hydrated(store);
  return store;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const AT = '2027-01-20T10:00:00.000Z';
const ITEM = {
  exerciseId: 'sb-1-01-e2',
  courseId: 'simple-bible',
  lessonId: 'sb-1-01',
  level: 1 as const,
  dueDate: localDate('2027-01-21'),
};

describe('server store', () => {
  it('R29: the official snapshot and the sync time survive a restart; the status does not', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().saveSnapshot(fakeServerState(), AT);
    store.getState().setStatus('waiting');
    await flush();
    const reopened = (await open(kv)).getState();
    expect([reopened.snapshot, reopened.lastSyncAt, reopened.status]).toEqual([
      fakeServerState(),
      AT,
      'idle',
    ]);
    expect(JSON.parse(kv.snapshot().server ?? '').version).toBe(SERVER_VERSION);
  });

  it('D43: a damaged snapshot is dropped until the next sync', async () => {
    const kv = memoryKeyValue({
      server: JSON.stringify({
        state: { snapshot: { today: 'soon' }, lastSyncAt: AT },
        version: 1,
      }),
    });
    expect((await open(kv)).getState().snapshot).toBeNull();
  });

  it('D59: sign-out clears the snapshot and the review queue', async () => {
    const store = await open();
    store.getState().saveSnapshot(fakeServerState(), AT);
    store.getState().saveReview({ cursor: 3, full: true, items: [ITEM], deleted: [] });
    store.getState().resetAll();
    expect([
      store.getState().snapshot,
      store.getState().lastSyncAt,
      store.getState().review,
    ]).toEqual([null, null, null]);
  });

  it('D64: the review queue and its cursor survive a restart', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().saveReview({ cursor: 3, full: true, items: [ITEM], deleted: [] });
    await flush();
    expect((await open(kv)).getState().review).toEqual({ cursor: 3, items: [ITEM] });
  });

  it('D43: a snapshot saved before Step 3 loads with no review queue', async () => {
    const kv = memoryKeyValue({
      server: JSON.stringify({
        state: { snapshot: fakeServerState(), lastSyncAt: AT },
        version: SERVER_VERSION,
      }),
    });
    const state = (await open(kv)).getState();
    expect([state.snapshot, state.review]).toEqual([fakeServerState(), null]);
  });

  it('D94: a version-1 snapshot moves old completions to the retired ID and drops old Practice items, once', async () => {
    const course = fakeServerState().courses[0];
    if (!course) throw new Error('fixture');
    const saved = fakeServerState({
      streak: { current: 4, longest: 9 },
      courses: [{ ...course, completedLessonIds: ['sb-1-01', 'sb-3-05', 'sb-4-01'] }],
    });
    const newItem = { ...ITEM, exerciseId: 'sb-1-01-e22' };
    const kv = memoryKeyValue({
      server: JSON.stringify({
        state: { snapshot: saved, lastSyncAt: AT, review: { cursor: 7, items: [ITEM, newItem] } },
        version: 1,
      }),
    });
    const state = (await open(kv)).getState();
    expect(state.snapshot?.courses[0]?.completedLessonIds).toEqual([
      'sb-1-01.old',
      'sb-3-05.old',
      'sb-4-01',
    ]);
    expect(state.snapshot?.streak).toEqual({ current: 4, longest: 9 });
    expect(state.review).toEqual({ cursor: 7, items: [newItem] });

    // Saved again as version 2: a later sync's new sb-1-01 is never renamed.
    state.saveSnapshot(
      fakeServerState({ courses: [{ ...course, completedLessonIds: ['sb-1-01'] }] }),
      AT,
    );
    await flush();
    expect((await open(kv)).getState().snapshot?.courses[0]?.completedLessonIds).toEqual([
      'sb-1-01',
    ]);
  });

  it('D96: the mark survives a restart, so lessons up to it stay open offline', async () => {
    const kv = memoryKeyValue();
    const course = { courseId: 'simple-bible', active: true, completedLessonIds: ['sb-4-01'] };
    (await open(kv))
      .getState()
      .saveSnapshot(fakeServerState({ courses: [{ ...course, currentLessonId: 'sb-4-03' }] }), AT);
    await flush();
    const snapshot = (await open(kv)).getState().snapshot;
    const saved = snapshot?.courses[0];
    if (!saved) throw new Error('snapshot');
    const order = ['sb-4-01', 'sb-4-02', 'sb-4-03', 'sb-4-04'];
    expect(
      lessonStates(order, saved.completedLessonIds, saved.currentLessonId).map((x) => x.state),
    ).toEqual(['done', 'current', 'current', 'locked']);
  });

  it('D96, D94: an old mark in a version-1 snapshot opens none of the new lessons', async () => {
    const saved = fakeServerState({
      courses: [
        {
          courseId: 'simple-bible',
          active: true,
          currentLessonId: 'sb-3-02',
          completedLessonIds: ['sb-1-01', 'sb-1-02'],
        },
      ],
    });
    const kv = memoryKeyValue({
      server: JSON.stringify({
        state: { snapshot: saved, lastSyncAt: AT, review: null },
        version: 1,
      }),
    });
    const course = (await open(kv)).getState().snapshot?.courses[0];
    if (!course) throw new Error('snapshot');
    const order = ['sb-1-01', 'sb-1-02', 'sb-1-03', 'sb-3-01', 'sb-3-02', 'sb-3-03'];
    expect(
      lessonStates(order, course.completedLessonIds, course.currentLessonId).map((x) => x.state),
    ).toEqual(['current', 'locked', 'locked', 'locked', 'locked', 'locked']);
  });
});

it('R29: a slow status write cannot replace a later official snapshot after restart', async () => {
  const kv = memoryKeyValue();
  let release = () => {};
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  let first = true;
  const store = await open({
    ...kv,
    async setItem(key, value) {
      if (first) {
        first = false;
        await blocked;
      }
      await kv.setItem(key, value);
    },
  });
  store.getState().setStatus('syncing');
  const snapshot = fakeServerState({ todayMinutes: 4, streak: { current: 3, longest: 3 } });
  store.getState().saveSnapshot(snapshot, AT);
  store.getState().setStatus('idle');
  await flush();
  release();
  await flush();
  const reopened = await open(kv);
  expect(reopened.getState().snapshot).toMatchObject({ todayMinutes: 4, streak: { current: 3 } });
});
