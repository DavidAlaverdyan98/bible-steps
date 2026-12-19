import { memoryKeyValue } from '@/data/keyValue';
import { localDate } from '@/domain/time.ts';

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
