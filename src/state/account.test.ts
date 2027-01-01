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
  const {
    userId,
    email,
    consent,
    username,
    avatarId,
    challengePushMuted,
    usernameReset,
    profileToSend,
    coursesToSend,
    pushAsked,
    pushToken,
    pushTokenSavedAt,
    pushToForget,
    savedLessonsNote,
  } = s.getState();
  return {
    userId,
    email,
    consent,
    username,
    avatarId,
    challengePushMuted,
    usernameReset,
    profileToSend,
    coursesToSend,
    pushAsked,
    pushToken,
    pushTokenSavedAt,
    pushToForget,
    savedLessonsNote,
  };
};

describe('account store', () => {
  it('D57: an older accepted version prompts again after restart', async () => {
    const kv = memoryKeyValue({
      account: JSON.stringify({
        version: ACCOUNT_VERSION,
        state: { ...SIGNED_OUT, userId: 'u', consent: 'none', acceptedVersion: 'old' },
      }),
    });
    expect((await open(kv)).getState().consent).toBe('new_terms');
  });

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

  it('R5: course changes wait while signed in, also after a restart; the last change of a course wins', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().queueCourse({ courseId: 'a', action: 'add' }); // signed out: ignored
    store.getState().signedIn('user-1', null, 'none');
    store.getState().queueCourse({ courseId: 'a', action: 'add' });
    store.getState().queueCourse({ courseId: 'b', action: 'add' });
    store.getState().queueCourse({ courseId: 'a', action: 'remove' });
    await flush();
    const again = await open(kv);
    expect(again.getState().coursesToSend).toEqual([
      { courseId: 'b', action: 'add' },
      { courseId: 'a', action: 'remove' },
    ]);
    again.getState().courseSent({ courseId: 'a', action: 'add' }); // an older change: kept
    again.getState().courseSent({ courseId: 'b', action: 'add' });
    expect(again.getState().coursesToSend).toEqual([{ courseId: 'a', action: 'remove' }]);
  });

  it('R26, D31, D80: username, avatar, push mute and the rename notice persist across restarts and clear on resetAll', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().setProfile({
      username: 'ignored',
      avatarId: 'sunrise',
      challengePushMuted: true,
      usernameReset: false,
    });
    expect(store.getState().username).toBeNull(); // signed out: ignored
    store.getState().signedIn('user-1', 'a@example.com', 'none');
    store.getState().setProfile({
      username: 'David_2026',
      avatarId: 'hills',
      challengePushMuted: true,
      usernameReset: true,
    });
    await flush();
    expect(data(await open(kv))).toMatchObject({
      username: 'David_2026',
      avatarId: 'hills',
      challengePushMuted: true,
      usernameReset: true,
    });
    store.getState().resetAll();
    await flush();
    expect(data(await open(kv))).toEqual(SIGNED_OUT);
  });

  it('D31: migrates a v1 account (before Step 4) without losing sign-in or queued changes', async () => {
    const kv = memoryKeyValue({
      account: JSON.stringify({
        state: {
          userId: 'u',
          email: 'a@example.com',
          consent: 'none',
          profileToSend: { dailyGoal: 15 },
          coursesToSend: [{ courseId: 'simple-bible', action: 'add' }],
        },
        version: 1,
      }),
    });
    expect(data(await open(kv))).toEqual({
      ...SIGNED_OUT,
      userId: 'u',
      email: 'a@example.com',
      consent: 'none',
      profileToSend: { dailyGoal: 15 },
      coursesToSend: [{ courseId: 'simple-bible', action: 'add' }],
    });
  });

  it('an account saved before Step 3 loads with no course changes waiting', async () => {
    const kv = memoryKeyValue({
      account: JSON.stringify({
        state: { userId: 'u', email: null, consent: 'none', profileToSend: null },
        version: 1,
      }),
    });
    expect(data(await open(kv))).toEqual({ ...SIGNED_OUT, userId: 'u', consent: 'none' });
  });

  it('D43: a damaged saved account counts as signed out', async () => {
    const kv = memoryKeyValue({
      account: JSON.stringify({ state: { userId: 5, consent: 'maybe' }, version: ACCOUNT_VERSION }),
    });
    expect(data(await open(kv))).toEqual(SIGNED_OUT);
  });

  it('R40, D79: an account saved before Task 4.6 loads with no push token and not asked yet', async () => {
    const kv = memoryKeyValue({
      account: JSON.stringify({
        state: {
          userId: 'u',
          email: null,
          consent: 'none',
          profileToSend: null,
          coursesToSend: [],
        },
        version: ACCOUNT_VERSION,
      }),
    });
    const store = await open(kv);
    expect([store.getState().pushAsked, store.getState().pushToken]).toEqual([false, null]);
    store.getState().markPushAsked();
    store.getState().pushTokenSaved('ExponentPushToken[x]');
    await flush();
    const again = await open(kv);
    expect([again.getState().pushAsked, again.getState().pushToken]).toEqual([
      true,
      'ExponentPushToken[x]',
    ]);
    again.getState().resetAll();
    expect([again.getState().pushAsked, again.getState().pushToken]).toEqual([false, null]);
  });
});
