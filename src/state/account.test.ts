import { memoryKeyValue } from '@/data/keyValue';

import { ACCOUNT_VERSION, createAccountStore, SIGNED_OUT } from './account';
import { hydrated } from './testing';

async function open(kv = memoryKeyValue()) {
  const store = createAccountStore(kv);
  await hydrated(store);
  return store;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const data = (s: Awaited<ReturnType<typeof open>>) => {
  const { userId, email, consent, profileToSend } = s.getState();
  return { userId, email, consent, profileToSend };
};

describe('account store', () => {
  it('R25: starts signed out', async () => {
    expect(data(await open())).toEqual(SIGNED_OUT);
  });

  it('R25, D31: a sign-in and its consent are still there after a restart', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().signedIn('user-1', 'a@example.com', 'first');
    store.getState().consentGiven();
    await flush();
    expect(data(await open(kv))).toMatchObject({ userId: 'user-1', consent: 'none' });
    expect(JSON.parse(kv.snapshot().account ?? '').version).toBe(ACCOUNT_VERSION);
  });

  it('D1: profile changes wait while signed in; a change made while sending is kept', async () => {
    const store = await open();
    store.getState().queueProfile({ dailyGoal: 15 });
    expect(store.getState().profileToSend).toBeNull(); // signed out: nothing to send
    store.getState().signedIn('user-1', null, 'none');
    store.getState().queueProfile({ dailyGoal: 15 });
    store.getState().queueProfile({ uiLanguage: 'hy' });
    expect(store.getState().profileToSend).toEqual({ dailyGoal: 15, uiLanguage: 'hy' });
    store.getState().queueProfile({ dailyGoal: 20 });
    store.getState().profileSent({ dailyGoal: 15, uiLanguage: 'hy' });
    expect(store.getState().profileToSend).toEqual({ dailyGoal: 20 });
    store.getState().profileSent({ dailyGoal: 20 });
    expect(store.getState().profileToSend).toBeNull();
  });

  it('D59: resetAll signs out, also after a restart', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().signedIn('user-1', 'a@example.com', 'none');
    store.getState().resetAll();
    await flush();
    expect(data(await open(kv))).toEqual(SIGNED_OUT);
  });

  it('D43: a damaged saved account counts as signed out', async () => {
    const kv = memoryKeyValue({
      account: JSON.stringify({ state: { userId: 5, consent: 'maybe' }, version: ACCOUNT_VERSION }),
    });
    expect(data(await open(kv))).toEqual(SIGNED_OUT);
  });
});
