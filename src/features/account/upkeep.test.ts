import type { Backend, Profile, ProfileUpdate } from '@/api/backend';
import { memoryKeyValue } from '@/data/keyValue';
import { createSyncEngine } from '@/data/sync';
import { TERMS_VERSION } from '@/domain/config.ts';
import { localDate } from '@/domain/time.ts';
import { err, ok } from '@/lib/result';
import { createAccountStore } from '@/state/account';
import { createLampChoiceStore } from '@/state/lampChoice';
import { createProgressStore } from '@/state/progress';
import { createServerStore } from '@/state/server';
import { createSettingsStore } from '@/state/settings';
import { fakeResult, fakeServerState, hydrated } from '@/state/testing';

import type { AccountDeps } from './accountFlow';
import { checkAccountAtStart, followProfileChanges, syncAccount } from './upkeep';

const AT = '2027-01-11T09:00:00.000Z';
const profile: Profile = {
  dailyGoal: 10,
  uiLanguage: 'en',
  username: null,
  avatarId: null,
  challengePushMuted: false,
  showSupporterBadge: false,
  usernameReset: false,
  consentLearningDataAt: AT,
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: AT,
  ageConfirmedAt: AT,
};

async function setup(opts: { session?: 'ok' | 'gone' | 'offline'; profile?: Profile } = {}) {
  const stores = {
    account: createAccountStore(memoryKeyValue()),
    progress: createProgressStore(memoryKeyValue()),
    settings: createSettingsStore(memoryKeyValue()),
    server: createServerStore(memoryKeyValue()),
    lamps: createLampChoiceStore(memoryKeyValue()),
  };
  await Promise.all(Object.values(stores).map(hydrated));
  stores.account.getState().signedIn('user-1', null, 'none');
  const updates: ProfileUpdate[] = [];
  const backend: Backend = {
    currentUser: () =>
      Promise.resolve(
        opts.session === 'offline'
          ? err({ kind: 'offline' as const })
          : ok(opts.session === 'gone' ? null : { userId: 'user-1', email: null }),
      ),
    signIn: () => Promise.reject(new Error('not used')),
    signOut: () => Promise.resolve(),
    readProfile: () => Promise.resolve(ok(opts.profile ?? profile)),
    updateProfile: (u) => {
      updates.push(u);
      return Promise.resolve(ok(profile));
    },
    deleteAccount: () => Promise.resolve(ok(true as const)),
    sync: () => Promise.resolve(ok({ verdicts: [], state: fakeServerState({ courses: [] }) })),
    refreshSession: () => Promise.resolve(ok(true as const)),
    enroll: () => Promise.resolve(ok([])),
  };
  const deps: AccountDeps = {
    backend,
    idToken: () => Promise.reject(new Error('not used')),
    signOutNative: () => Promise.resolve(),
    stores,
    now: () => new Date(AT),
    today: () => localDate('2027-01-11'),
    sync: createSyncEngine({
      backend,
      stores,
      now: () => new Date(AT),
      timeZone: () => 'Asia/Yerevan',
      appVersion: '1.0.0',
      random: () => 0.5,
      timers: { set: () => 0, clear: () => {} },
    }),
  };
  return { deps, stores, updates };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('account upkeep', () => {
  it('D79: a session gone elsewhere leaves the push token for the next account to forget', async () => {
    const { deps, stores } = await setup({ session: 'gone' });
    stores.account.getState().pushTokenSaved('ExponentPushToken[abc]', AT);
    await checkAccountAtStart(deps);
    expect(stores.account.getState().userId).toBeNull();
    expect(stores.account.getState().pushToForget).toBe('ExponentPushToken[abc]');
  });

  it('D57: reconnect waits for the pending terms check and never uploads under old terms', async () => {
    const { deps, stores, updates } = await setup();
    const send = jest.spyOn(deps.backend, 'sync');
    stores.account.getState().queueProfile({ dailyGoal: 15 });
    stores.progress.getState().addResult(fakeResult());
    let release = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    deps.backend.readProfile = async () => {
      await pending;
      return ok({ ...profile, termsVersion: 'old' });
    };
    const start = checkAccountAtStart(deps);
    const reconnect = syncAccount(deps);
    await flush();
    release();
    await Promise.all([start, reconnect]);
    expect(send).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
    expect(stores.account.getState().consent).toBe('new_terms');
    expect(stores.progress.getState().results).toHaveLength(1);
  });

  it('D57: after offline startup, reconnect checks consent before flushing', async () => {
    const { deps, stores } = await setup({
      session: 'offline',
      profile: { ...profile, termsVersion: 'old' },
    });
    await checkAccountAtStart(deps);
    deps.backend.currentUser = async () => ok({ userId: 'user-1', email: null });
    const send = jest.spyOn(deps.backend, 'sync');
    await syncAccount(deps);
    expect(stores.account.getState().consent).toBe('new_terms');
    expect(send).not.toHaveBeenCalled();
  });

  it('D57: a new terms version asks again at the next start', async () => {
    const { deps, stores } = await setup({ profile: { ...profile, termsVersion: '2025-01-01' } });
    await checkAccountAtStart(deps);
    expect(stores.account.getState().consent).toBe('new_terms');
  });

  it('R28, D63: a session that is gone (e.g. the account was deleted on another phone) ends the account here, keeping its unsent lessons as its own', async () => {
    const { deps, stores } = await setup({ session: 'gone' });
    const signOutNative = jest.fn(() => Promise.resolve());
    deps.signOutNative = signOutNative;
    stores.server.getState().saveSnapshot(fakeServerState(), AT);
    stores.progress
      .getState()
      .addResult(fakeResult({ clientResultId: 'judged', sync: 'accepted' }));
    stores.progress.getState().addResult(fakeResult({ clientResultId: 'unsent', sync: 'pending' }));
    stores.settings.getState().setDailyGoal(20, localDate('2027-01-11'));
    await checkAccountAtStart(deps);
    expect(stores.account.getState().userId).toBeNull();
    // No official numbers and no judged lessons (a new account would never receive them); the
    // unsent one stays, marked as user-1's, and the app starts again at S01.
    expect(stores.server.getState().snapshot).toBeNull();
    expect(stores.progress.getState().results).toEqual([
      expect.objectContaining({ clientResultId: 'unsent', sync: 'local', owner: 'user-1' }),
    ]);
    expect(stores.settings.getState().onboardingDone).toBe(false);
    expect(signOutNative).toHaveBeenCalled();
  });

  it('D58: a vanished first-consent session leaves pre-sign-up lessons unowned', async () => {
    const { deps, stores } = await setup({ session: 'gone' });
    stores.account.getState().signedIn('user-1', null, 'first');
    stores.progress.getState().addResult(fakeResult());
    await checkAccountAtStart(deps);
    expect(stores.progress.getState().results).toEqual([fakeResult()]);
    expect(stores.account.getState().userId).toBeNull();
  });

  it('D34: starting offline with an expired token keeps the phone signed in', async () => {
    const { deps, stores } = await setup({ session: 'offline' });
    await checkAccountAtStart(deps);
    expect(stores.account.getState()).toMatchObject({ userId: 'user-1', consent: 'none' });
  });

  it('D1: a goal or language changed on the phone is sent to the server', async () => {
    const { deps, stores, updates } = await setup();
    const stop = followProfileChanges(deps);
    stores.settings.getState().setDailyGoal(20, localDate('2027-01-11'));
    stores.settings.getState().setUiLanguage('hy');
    await flush();
    stop();
    stores.settings.getState().setDailyGoal(5, localDate('2027-01-11'));
    await flush();
    // Both changes were made before the first request left: one request carries both.
    expect(updates).toEqual([{ dailyGoal: 20, uiLanguage: 'hy' }]);
  });

  it('R5, D1: syncAccount flushes queued profile and course changes before syncing', async () => {
    const { deps, stores, updates } = await setup();
    const enrolls: [string, string][] = [];
    deps.backend.enroll = (courseId, action) => {
      enrolls.push([courseId, action]);
      return Promise.resolve(ok([]));
    };
    stores.account.getState().queueProfile({ dailyGoal: 15 });
    stores.account.getState().queueCourse({ courseId: 'deeper-bible', action: 'add' });
    await syncAccount(deps);
    expect(updates).toEqual([{ dailyGoal: 15 }]);
    expect(enrolls).toEqual([['deeper-bible', 'add']]);
    expect(stores.account.getState().profileToSend).toBeNull();
    expect(stores.account.getState().coursesToSend).toEqual([]);
  });
});
