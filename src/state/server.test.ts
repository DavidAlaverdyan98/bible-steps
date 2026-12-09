import { memoryKeyValue } from '@/data/keyValue';

import { createServerStore, SERVER_VERSION } from './server';
import { fakeServerState, hydrated } from './testing';

async function open(kv = memoryKeyValue()) {
  const store = createServerStore(kv);
  await hydrated(store);
  return store;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const AT = '2027-01-20T10:00:00.000Z';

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

  it('D59: sign-out clears the snapshot', async () => {
    const store = await open();
    store.getState().saveSnapshot(fakeServerState(), AT);
    store.getState().resetAll();
    expect([store.getState().snapshot, store.getState().lastSyncAt]).toEqual([null, null]);
  });
});
