import { memoryKeyValue } from '@/data/keyValue';

import { createLampChoiceStore } from './lampChoice';
import { hydrated } from './testing';

async function open(kv = memoryKeyValue()) {
  const store = createLampChoiceStore(kv);
  await hydrated(store);
  return store;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('lamp choice store (D92)', () => {
  test('D92: each account keeps its own choice on this phone', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().choose('user-a', 'apricot');
    store.getState().choose('user-b', 'sevan');
    await flush();
    const again = await open(kv);
    expect(again.getState().byUser).toEqual({ 'user-a': 'apricot', 'user-b': 'sevan' });
  });

  test('D92: forgetting an account removes only its choice', async () => {
    const store = await open();
    store.getState().choose('user-a', 'apricot');
    store.getState().choose('user-b', 'sevan');
    store.getState().forget('user-a');
    expect(store.getState().byUser).toEqual({ 'user-b': 'sevan' });
  });

  test('D92: a damaged saved choice is dropped (D43)', async () => {
    const kv = memoryKeyValue({ lampChoice: JSON.stringify({ state: { byUser: 7 }, version: 1 }) });
    const store = await open(kv);
    expect(store.getState().byUser).toEqual({});
  });
});
