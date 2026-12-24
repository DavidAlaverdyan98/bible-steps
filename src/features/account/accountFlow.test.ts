import type { Backend, Profile, ProfileUpdate, SyncRequest } from '@/api/backend';
import { fakeSyncServer } from '@/api/testing';
import { checkAccountAtStart } from './upkeep';
import { memoryKeyValue } from '@/data/keyValue';
import { createSyncEngine } from '@/data/sync';
import { TERMS_VERSION } from '@/domain/config.ts';
import { localDate } from '@/domain/time.ts';
import { err, ok } from '@/lib/result';
import { createAccountStore } from '@/state/account';
import { createLampChoiceStore } from '@/state/lampChoice';
import { createProgressStore } from '@/state/progress';
import { createServerStore } from '@/state/server';
import type { ServerState } from '@/state/schemas';
import { createSettingsStore } from '@/state/settings';
import { fakeResult, fakeServerState, hydrated } from '@/state/testing';

import {
  acceptConsent,
  cancelConsent,
  deleteAccount,
  deleteOtherAccountsLessons,
  pushProfile,
  signIn,
  signInLocalDev,
  signOut,
  unsavedBeforeCancel,
  unsavedBeforeSignOut,
  unsavedFromOtherAccounts,
  type AccountDeps,
} from './accountFlow';

const AT = '2027-01-11T09:00:00.000Z';
const consented: Profile = {
  dailyGoal: 15,
  uiLanguage: 'hy',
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
const fresh: Profile = {
  dailyGoal: 10,
  uiLanguage: null,
  username: null,
  avatarId: null,
  challengePushMuted: false,
  showSupporterBadge: false,
  usernameReset: false,
  consentLearningDataAt: null,
  termsVersion: null,
  termsAcceptedAt: null,
  ageConfirmedAt: null,
};

/** A fake server that records calls. `profile` is what it holds; sync accepts everything. */
type FakeOpts = {
  offline?: boolean;
  /** The first delete-account answer is a refused token. */
  deleteRefused?: boolean;
  /** What a session refresh answers. */
  refresh?: 'ok' | 'gone';
  /** Who signs in (default user-1). */
  userId?: string;
  /** Override the courses returned by sync. */
  courses?: ServerState['courses'];
};

function fakeBackend(profile: Profile, opts: FakeOpts = {}) {
  const calls = {
    updates: [] as ProfileUpdate[],
    syncs: [] as SyncRequest[],
    deleted: 0,
    signedOut: 0,
    enrolls: [] as [string, string][],
  };
  let held = { ...profile };
  const backend: Backend = {
    refreshSession: () =>
      Promise.resolve(
        opts.refresh === 'gone' ? err({ kind: 'unauthorized' as const }) : ok(true as const),
      ),
    currentUser: () =>
      Promise.resolve(ok({ userId: opts.userId ?? 'user-1', email: 'a@example.com' })),
    signIn: () => Promise.resolve(ok({ userId: opts.userId ?? 'user-1', email: 'a@example.com' })),
    signOut: () => {
      calls.signedOut++;
      return Promise.resolve();
    },
    readProfile: () => Promise.resolve(ok(held)),
    updateProfile: (u) => {
      calls.updates.push(u);
      if (opts.offline) return Promise.resolve(err({ kind: 'offline' as const }));
      held = {
        ...held,
        ...(u.dailyGoal !== undefined && { dailyGoal: u.dailyGoal }),
        ...(u.uiLanguage !== undefined && { uiLanguage: u.uiLanguage }),
        ...(u.acceptConsent && {
          consentLearningDataAt: AT,
          termsVersion: TERMS_VERSION,
          termsAcceptedAt: AT,
          ageConfirmedAt: AT,
        }),
      };
      return Promise.resolve(ok(held));
    },
    deleteAccount: () => {
      calls.deleted++;
      if (opts.deleteRefused && calls.deleted === 1) {
        return Promise.resolve(err({ kind: 'unauthorized' as const }));
      }
      if (opts.offline) return Promise.resolve(err({ kind: 'offline' as const }));
      return Promise.resolve(ok(true as const));
    },
    enroll: (courseId, action) => {
      calls.enrolls.push([courseId, action]);
      if (opts.offline) return Promise.resolve(err({ kind: 'offline' as const }));
      return Promise.resolve(ok([]));
    },
    sync: (request) => {
      calls.syncs.push(request);
      if (opts.offline) return Promise.resolve(err({ kind: 'offline' as const }));
      return Promise.resolve(
        ok({
          verdicts: request.results.map((r) => ({
            clientResultId: r.clientResultId,
            status: 'accepted' as const,
            flags: [],
            localDate: r.localDate,
            minutes: r.estMinutes,
          })),
          state: fakeServerState({
            dailyGoal: held.dailyGoal,
            courses: opts.courses ?? [
              {
                courseId: 'simple-bible',
                active: true,
                currentLessonId: 'sb-1-02',
                completedLessonIds: ['sb-1-01'],
              },
            ],
          }),
        }),
      );
    },
  };
  return { backend, calls };
}

async function setup(profile: Profile, opts: FakeOpts & { onboarded?: boolean } = {}) {
  const stores = {
    account: createAccountStore(memoryKeyValue()),
    progress: createProgressStore(memoryKeyValue()),
    settings: createSettingsStore(memoryKeyValue()),
    server: createServerStore(memoryKeyValue()),
    lamps: createLampChoiceStore(memoryKeyValue()),
  };
  await Promise.all(Object.values(stores).map(hydrated));
  if (opts.onboarded !== false) {
    stores.settings.getState().addCourse('simple-bible', AT);
    stores.settings.getState().completeOnboarding();
  }
  const { backend, calls } = fakeBackend(profile, opts);
  const nativeSignOut = jest.fn(() => Promise.resolve());
  const deps: AccountDeps = {
    backend,
    idToken: (provider) => Promise.resolve(ok({ provider, token: 'id-token' })),
    signOutNative: nativeSignOut,
    stores,
    now: () => new Date('2027-01-11T10:00:00.000Z'),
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
  return { deps, stores, calls, nativeSignOut };
}

describe('account flow', () => {
  it('R25, R27, D18: sign-up after the first lesson saves consent and sends that lesson', async () => {
    const { deps, stores, calls } = await setup(fresh);
    stores.progress.getState().addResult(fakeResult());
    expect(await signIn(deps, 'google', 'sign_up')).toEqual(ok('done'));
    expect(calls.updates).toEqual([{ acceptConsent: true, dailyGoal: 10 }]);
    expect(calls.syncs[0]?.results.map((r) => r.clientResultId)).toEqual([
      fakeResult().clientResultId,
    ]);
    // Only the fields the server accepts are sent (D55).
    expect(Object.keys(calls.syncs[0]?.results[0] ?? {})).not.toContain('sync');
    expect(stores.progress.getState().results[0]?.sync).toBe('accepted');
    expect(stores.account.getState()).toMatchObject({ userId: 'user-1', consent: 'none' });
  });

  it('D57: an account with old terms that signs up again accepts the new ones, keeping its goal', async () => {
    const { deps, calls, stores } = await setup({ ...consented, termsVersion: '2025-01-01' });
    expect(await signIn(deps, 'apple', 'sign_up')).toEqual(ok('done'));
    expect(calls.updates).toEqual([{ acceptConsent: true }]);
    // D58: the phone takes the account's goal and language.
    expect([stores.settings.getState().dailyGoal, stores.settings.getState().uiLanguage]).toEqual([
      15,
      'hy',
    ]);
  });

  it('R25: signing in on a new phone restores the goal, language and courses', async () => {
    const { deps, stores, calls } = await setup(consented, { onboarded: false });
    expect(await signIn(deps, 'google', 'sign_in')).toEqual(ok('done'));
    expect(calls.updates).toEqual([]);
    const s = stores.settings.getState();
    expect([s.dailyGoal, s.uiLanguage, s.onboardingDone]).toEqual([15, 'hy', true]);
    expect(s.activeCourses.map((c) => c.courseId)).toEqual(['simple-bible']);
    // Finished lessons and the official streak come from the saved snapshot (R29).
    expect(stores.server.getState().snapshot?.courses[0]?.completedLessonIds).toEqual(['sb-1-01']);
  });

  it('D14: restoring courses on a new phone keeps each server addedAt timestamp', async () => {
    const { deps, stores } = await setup(consented, {
      onboarded: false,
      courses: [
        {
          courseId: 'simple-bible',
          active: true,
          addedAt: '2027-01-01T08:00:00.000Z',
          currentLessonId: 'sb-1-02',
          completedLessonIds: ['sb-1-01'],
        },
        {
          courseId: 'deeper-bible',
          active: true,
          addedAt: '2027-01-05T12:00:00.000Z',
          currentLessonId: 'db-1-01',
          completedLessonIds: [],
        },
      ],
    });
    expect(await signIn(deps, 'google', 'sign_in')).toEqual(ok('done'));
    expect(stores.settings.getState().activeCourses).toEqual([
      { courseId: 'simple-bible', addedAt: '2027-01-01T08:00:00.000Z', active: true },
      { courseId: 'deeper-bible', addedAt: '2027-01-05T12:00:00.000Z', active: true },
    ]);
  });

  it('D58: "I already have an account" without consent asks first; Cancel deletes the new account', async () => {
    const { deps, stores, calls, nativeSignOut } = await setup(fresh, { onboarded: false });
    stores.progress.getState().addResult(fakeResult());
    expect(await signIn(deps, 'google', 'sign_in')).toEqual(ok('consent'));
    expect(calls.syncs).toEqual([]); // nothing is sent before consent
    await cancelConsent(deps);
    expect(calls.deleted).toBe(1);
    expect(nativeSignOut).toHaveBeenCalled();
    expect(stores.account.getState().userId).toBeNull();
    // This phone's own lesson stays.
    expect(stores.progress.getState().results).toHaveLength(1);
  });

  it("D58: accepting after sign-in saves consent with this phone's goal, then syncs", async () => {
    const { deps, stores, calls } = await setup(fresh, { onboarded: false });
    stores.settings.getState().setDailyGoal(20, localDate('2027-01-11'));
    stores.settings.getState().setUiLanguage('en');
    await signIn(deps, 'apple', 'sign_in');
    expect(await acceptConsent(deps)).toEqual(ok('done'));
    expect(calls.updates).toEqual([{ acceptConsent: true, dailyGoal: 20, uiLanguage: 'en' }]);
    expect(calls.syncs).toHaveLength(1);
  });

  it('R5, D18: courses added on this phone before sign-up are sent to the new account', async () => {
    const { deps, stores, calls } = await setup(fresh);
    stores.settings.getState().addCourse('deeper-bible', AT);
    stores.settings.getState().addCourse('apologetics', AT);
    stores.settings.getState().removeCourse('apologetics');
    expect(await signIn(deps, 'apple', 'sign_up')).toEqual(ok('done'));
    // Simple Bible is on the server already (the fake sync says so); a removed course isn't sent.
    expect(calls.enrolls).toEqual([['deeper-bible', 'add']]);
  });

  it('D58: offline cancellation keeps the identity and first lesson until a confirmed retry', async () => {
    const { deps, stores, calls } = await setup(fresh);
    stores.progress.getState().addResult(fakeResult());
    await signIn(deps, 'google', 'sign_in');
    const remove = jest
      .spyOn(deps.backend, 'deleteAccount')
      .mockResolvedValueOnce(err({ kind: 'offline' }));
    expect(await cancelConsent(deps)).toEqual(err({ kind: 'offline' }));
    expect(stores.account.getState().consent).toBe('first');
    expect(calls.signedOut).toBe(0);
    expect(await cancelConsent(deps)).toEqual(ok(true));
    expect(remove).toHaveBeenCalledTimes(2);
    expect(stores.account.getState().userId).toBeNull();
    expect(stores.progress.getState().results).toEqual([fakeResult()]);
    expect(calls.syncs).toEqual([]);
  });

  it('D58: a different session cannot be deleted on cancellation retry', async () => {
    const { deps, calls } = await setup(fresh);
    await signIn(deps, 'google', 'sign_in');
    deps.backend.currentUser = async () => ok({ userId: 'another', email: null });
    expect(await cancelConsent(deps)).toEqual(err({ kind: 'unauthorized' }));
    expect(calls.deleted).toBe(0);
  });

  it('D57: Cancel on new terms only signs out; nothing is deleted', async () => {
    const { deps, stores, calls } = await setup({ ...consented, termsVersion: '2025-01-01' });
    expect(await signIn(deps, 'google', 'sign_in')).toEqual(ok('consent'));
    expect(stores.account.getState().consent).toBe('new_terms');
    await cancelConsent(deps);
    expect([calls.deleted, calls.signedOut]).toEqual([0, 1]);
  });

  it('D57, D59: Cancel on new terms counts the unsent lessons it would lose; a new account loses none', async () => {
    const old = await setup({ ...consented, termsVersion: '2025-01-01' });
    old.stores.progress.getState().addResult(fakeResult());
    await signIn(old.deps, 'google', 'sign_in');
    expect(unsavedBeforeCancel(old.deps)).toBe(1);

    const brandNew = await setup(fresh, { onboarded: false });
    brandNew.stores.progress.getState().addResult(fakeResult());
    await signIn(brandNew.deps, 'google', 'sign_in');
    expect(brandNew.stores.account.getState().consent).toBe('first');
    expect(unsavedBeforeCancel(brandNew.deps)).toBe(0);
  });

  it('D57, D63: Cancel on new terms also clears the old account numbers and lessons from this phone', async () => {
    const { deps, stores } = await setup({ ...consented, termsVersion: '2025-01-01' });
    await signIn(deps, 'google', 'sign_in');
    stores.server.getState().saveSnapshot(fakeServerState(), '2027-01-11T09:00:00.000Z');
    stores.progress.getState().addResult(fakeResult({ sync: 'accepted' }));
    await cancelConsent(deps);
    expect(stores.account.getState().userId).toBeNull();
    expect(stores.server.getState().snapshot).toBeNull();
    expect(stores.progress.getState().results).toEqual([]);
  });

  it('R25: a cancelled Apple or Google sheet changes nothing', async () => {
    const { deps, stores, calls } = await setup(fresh);
    deps.idToken = () => Promise.resolve(err({ kind: 'cancelled' as const }));
    expect(await signIn(deps, 'apple', 'sign_up')).toEqual(err({ kind: 'cancelled' }));
    expect(stores.account.getState().userId).toBeNull();
    expect(calls.updates).toEqual([]);
  });

  it('D1: a goal changed on the phone is sent once, then forgotten', async () => {
    const { deps, stores, calls } = await setup(consented);
    await signIn(deps, 'google', 'sign_in');
    stores.account.getState().queueProfile({ dailyGoal: 5 });
    await pushProfile(deps);
    await pushProfile(deps);
    expect(calls.updates).toEqual([{ dailyGoal: 5 }]);
    expect(stores.account.getState().profileToSend).toBeNull();
  });

  it('D18, D59: a lesson finished after sign-in is sent; sign-out then has nothing left', async () => {
    const { deps, stores, calls } = await setup(consented);
    await signIn(deps, 'google', 'sign_in');
    // As the lesson player saves it: 'local'.
    stores.progress.getState().addResult(fakeResult());
    expect(await unsavedBeforeSignOut(deps)).toBe(0);
    expect(calls.syncs.at(-1)?.results).toHaveLength(1);
  });

  it('D59: offline, sign-out reports the unsaved results, and signing out clears the phone', async () => {
    const { deps, stores, calls } = await setup(consented, { offline: true });
    await signIn(deps, 'google', 'sign_in');
    stores.progress.getState().addResult(fakeResult());
    stores.progress.getState().addResult(fakeResult({ clientResultId: 'id-2' }));
    expect(await unsavedBeforeSignOut(deps)).toBe(2);
    stores.server.getState().saveSnapshot(fakeServerState(), AT); // from an earlier sync
    await signOut(deps);
    expect(calls.signedOut).toBe(1);
    expect(stores.progress.getState().results).toEqual([]);
    expect(stores.settings.getState().onboardingDone).toBe(false);
    expect(stores.server.getState().snapshot).toBeNull();
    expect(stores.account.getState().userId).toBeNull();
  });

  it('R40, D79: sign-out forgets this phone’s push token before the session ends', async () => {
    const { deps, stores, calls } = await setup(consented);
    await signIn(deps, 'google', 'sign_in');
    stores.account.getState().pushTokenSaved('ExponentPushToken[abc]');
    await signOut(deps);
    expect(calls.updates.at(-1)).toEqual({ forgetPushToken: 'ExponentPushToken[abc]' });
    expect(calls.signedOut).toBe(1);
    expect(stores.account.getState().pushToken).toBeNull();
    expect(stores.account.getState().pushToForget).toBeNull();
  });

  it('R40, D79: offline, sign-out still signs out and clears the token here', async () => {
    const { deps, stores, calls } = await setup(consented, { offline: true });
    await signIn(deps, 'google', 'sign_in');
    stores.account.getState().pushTokenSaved('ExponentPushToken[abc]');
    await signOut(deps);
    expect(calls.signedOut).toBe(1);
    expect(stores.account.getState().pushToken).toBeNull();
    // D79: kept, so the next account on this phone forgets it on the server.
    expect(stores.account.getState().pushToForget).toBe('ExponentPushToken[abc]');
  });

  it('R28: deleting the account clears this phone and signs out everywhere it was signed in here', async () => {
    const { deps, stores, calls, nativeSignOut } = await setup(consented);
    await signIn(deps, 'google', 'sign_in');
    stores.progress.getState().addResult(fakeResult());
    expect(stores.server.getState().snapshot).not.toBeNull();
    expect(await deleteAccount(deps)).toEqual(ok(true));
    expect([calls.deleted, calls.signedOut]).toEqual([1, 1]);
    expect(nativeSignOut).toHaveBeenCalled();
    expect(stores.account.getState().userId).toBeNull();
    expect(stores.server.getState().snapshot).toBeNull();
    expect(stores.progress.getState().results).toEqual([]);
    expect(stores.settings.getState().onboardingDone).toBe(false);
  });

  it('R28: offline, nothing is deleted and this phone keeps everything', async () => {
    const { deps, stores, calls } = await setup(consented, { offline: true });
    await signIn(deps, 'google', 'sign_in');
    stores.progress.getState().addResult(fakeResult());
    expect(await deleteAccount(deps)).toEqual(err({ kind: 'offline' }));
    expect(calls.signedOut).toBe(0);
    expect(stores.account.getState().userId).toBe('user-1');
    expect(stores.progress.getState().results).toHaveLength(1);
    expect(stores.settings.getState().onboardingDone).toBe(true);
  });

  it('D92: deleting the account forgets only its own chosen lamp', async () => {
    const { deps, stores } = await setup(consented);
    await signIn(deps, 'google', 'sign_in');
    stores.lamps.getState().choose('user-1', 'apricot');
    stores.lamps.getState().choose('someone-else', 'sevan');
    expect(await deleteAccount(deps)).toEqual(ok(true));
    expect(stores.lamps.getState().byUser).toEqual({ 'someone-else': 'sevan' });
  });

  it('D92: offline, a failed delete keeps the chosen lamp', async () => {
    const { deps, stores } = await setup(consented, { offline: true });
    await signIn(deps, 'google', 'sign_in');
    stores.lamps.getState().choose('user-1', 'apricot');
    expect(await deleteAccount(deps)).toEqual(err({ kind: 'offline' }));
    expect(stores.lamps.getState().byUser).toEqual({ 'user-1': 'apricot' });
  });

  it('D59, R28: a native sign-out that fails never stops clearing the phone', async () => {
    const out = await setup(consented);
    await signIn(out.deps, 'google', 'sign_in');
    out.deps.signOutNative = () => Promise.reject(new Error('native'));
    await signOut(out.deps);
    expect(out.stores.account.getState().userId).toBeNull();

    const del = await setup(consented);
    await signIn(del.deps, 'google', 'sign_in');
    del.stores.progress.getState().addResult(fakeResult({ clientResultId: 'x' }));
    del.deps.signOutNative = () => Promise.reject(new Error('native'));
    expect(await deleteAccount(del.deps)).toEqual(ok(true));
    expect(del.stores.progress.getState().results).toEqual([]);
  });

  it('R28: an expired token is refreshed once, then the account is deleted', async () => {
    const { deps, stores, calls } = await setup(consented, { deleteRefused: true });
    await signIn(deps, 'google', 'sign_in');
    expect(await deleteAccount(deps)).toEqual(ok(true));
    expect(calls.deleted).toBe(2);
    expect(stores.account.getState().userId).toBeNull();
  });

  it('R28: a session that is gone never counts as deleted: the phone asks to sign in again', async () => {
    const { deps, stores, calls } = await setup(consented, {
      deleteRefused: true,
      refresh: 'gone',
    });
    await signIn(deps, 'google', 'sign_in');
    stores.progress.getState().addResult(fakeResult());
    // The server may still hold everything (a revoked session), so nothing claims a deletion.
    expect(await deleteAccount(deps)).toEqual(err({ kind: 'unauthorized' }));
    expect(calls.deleted).toBe(1);
    expect(stores.account.getState().userId).toBe('user-1');
    expect(stores.progress.getState().results).toHaveLength(1);
  });
});

describe('unsent lessons of an account that ended on this phone (D63)', () => {
  const kept = fakeResult({ clientResultId: 'kept-1', owner: 'user-1' });

  it('D63: the same user signing in again sends them, without the owner mark', async () => {
    const { deps, stores, calls } = await setup(consented);
    stores.progress.getState().addResult(kept);
    expect(await signIn(deps, 'google', 'sign_in')).toEqual(ok('done'));
    expect(calls.syncs[0]?.results.map((r) => r.clientResultId)).toEqual(['kept-1']);
    expect(Object.keys(calls.syncs[0]?.results[0] ?? {})).not.toContain('owner');
    expect(unsavedFromOtherAccounts(deps)).toBe(0);
  });

  it("D63: a different user doesn't send them; after the question they are deleted", async () => {
    const { deps, stores, calls } = await setup(consented, { userId: 'user-2' });
    stores.progress.getState().addResult(kept);
    expect(await signIn(deps, 'google', 'sign_in')).toEqual(ok('done'));
    expect(calls.syncs.flatMap((s) => s.results)).toEqual([]);
    expect(stores.progress.getState().results[0]?.sync).toBe('local');
    expect(unsavedFromOtherAccounts(deps)).toBe(1);
    deleteOtherAccountsLessons(deps);
    expect(stores.progress.getState().results).toEqual([]);
  });

  it('D18, D63: lessons made before any sign-up (no owner) go to the first account', async () => {
    const { deps, stores, calls } = await setup(consented, { userId: 'user-2' });
    stores.progress.getState().addResult(fakeResult({ clientResultId: 'before-1' }));
    stores.progress.getState().addResult(kept);
    await signIn(deps, 'google', 'sign_in');
    expect(calls.syncs.flatMap((s) => s.results).map((r) => r.clientResultId)).toEqual([
      'before-1',
    ]);
  });

  it('D81: signInLocalDev refuses when backend lacks signInLocalDev, and runs the same consent/sync flow when present', async () => {
    const { deps } = await setup(consented);
    expect(
      await signInLocalDev(deps, { email: 'test-a@local.test', password: 'pw' }, 'sign_in'),
    ).toEqual(err({ kind: 'unavailable' }));

    const localCalls: { email: string; password: string }[] = [];
    deps.backend.signInLocalDev = (email, password) => {
      localCalls.push({ email, password });
      return Promise.resolve(ok({ userId: 'local-a', email }));
    };
    expect(
      await signInLocalDev(deps, { email: 'test-a@local.test', password: 'pw' }, 'sign_in'),
    ).toEqual(ok('done'));
    expect(localCalls).toEqual([{ email: 'test-a@local.test', password: 'pw' }]);
  });
});

it('R29: start and fresh sign-ins fetch shared lesson and Practice totals even with an empty outbox', async () => {
  const server = fakeSyncServer();
  const phone = async () => {
    const { deps, stores } = await setup(consented, { onboarded: false });
    deps.backend.sync = server.backend.sync;
    expect(await signIn(deps, 'google', 'sign_in')).toEqual(ok('done'));
    return { deps, stores };
  };
  const a = await phone();
  a.stores.progress.getState().addResult(fakeResult());
  await a.deps.sync.syncNow();
  expect(a.stores.server.getState().snapshot).toMatchObject({
    todayMinutes: 4,
    streak: { current: 1 },
  });
  const b = await phone();
  expect(b.stores.progress.getState().results).toHaveLength(0);
  expect(b.stores.server.getState().snapshot).toMatchObject({
    todayMinutes: 4,
    streak: { current: 1 },
  });
  b.stores.progress
    .getState()
    .addResult(
      fakeResult({
        kind: 'practice',
        clientResultId: 'practice',
        estMinutes: 2,
        courseId: 'deeper-bible',
      }),
    );
  await b.deps.sync.syncNow();
  await checkAccountAtStart(a.deps);
  const reinstall = await phone();
  for (const device of [a, b, reinstall]) {
    expect(device.stores.server.getState().snapshot).toMatchObject({
      todayMinutes: 6,
      streak: { current: 1 },
      days: [{ sessions: 2 }],
    });
  }
});
