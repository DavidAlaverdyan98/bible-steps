import type { Backend, Profile } from '@/api/backend';
import { fakeSyncServer } from '@/api/testing';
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
import { fakeResult, hydrated } from '@/state/testing';

import {
  endAccountHere,
  signIn,
  signOut,
  unsavedFromOtherAccounts,
  type AccountDeps,
} from './accountFlow';
import { sendSavedLessons } from './savedLessons';

/* D104: learning without an account, then signing in. New accounts get everything at once;
   existing accounts get a note first; lessons made without an account go to one account only. */

const NOW = '2027-01-11T10:00:00.000Z';
const AT = '2027-01-01T09:00:00.000Z';
const uuid = (n: number) => `3b2c7a8e-0000-4000-8000-${String(n).padStart(12, '0')}`;
const consented = (): Profile => ({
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
});
const fresh = (): Profile => ({
  ...consented(),
  consentLearningDataAt: null,
  termsVersion: null,
  termsAcceptedAt: null,
  ageConfirmedAt: null,
});

/** Practice finished `hoursAgo` before NOW (Practice never waits behind a lesson). */
const savedLesson = (n: number, hoursAgo: number) =>
  fakeResult({
    clientResultId: uuid(n),
    kind: 'practice',
    lessonId: null,
    finishedAt: new Date(Date.parse(NOW) - hoursAgo * 3_600_000).toISOString(),
  });

/** A phone and a server with several accounts, each with its own results (and profile). */
async function setup(accounts: Record<string, Profile>) {
  let who = Object.keys(accounts)[0] ?? 'user-a';
  let offline = false;
  const servers = new Map(Object.keys(accounts).map((id) => [id, fakeSyncServer()]));
  const server = () => {
    const s = servers.get(who);
    if (!s) throw new Error(`no account ${who}`);
    return s;
  };
  const profiles = new Map(Object.entries(accounts));
  const profile = () => profiles.get(who) ?? fresh();
  const backend: Backend = {
    refreshSession: () => Promise.resolve(ok(true as const)),
    currentUser: () => Promise.resolve(ok({ userId: who, email: null })),
    signIn: () => Promise.resolve(ok({ userId: who, email: null })),
    signOut: () => Promise.resolve(),
    readProfile: () => Promise.resolve(ok(profile())),
    updateProfile: (u) => {
      if (u.acceptConsent) profiles.set(who, { ...profile(), ...consented() });
      return Promise.resolve(ok(profile()));
    },
    deleteAccount: () => Promise.resolve(ok(true as const)),
    enroll: () => Promise.resolve(ok([])),
    sync: (request) =>
      offline ? Promise.resolve(err({ kind: 'offline' as const })) : server().backend.sync(request),
  };
  const stores = {
    account: createAccountStore(memoryKeyValue()),
    progress: createProgressStore(memoryKeyValue()),
    settings: createSettingsStore(memoryKeyValue()),
    server: createServerStore(memoryKeyValue()),
    lamps: createLampChoiceStore(memoryKeyValue()),
  };
  await Promise.all(Object.values(stores).map(hydrated));
  stores.settings.getState().addCourse('simple-bible', AT);
  stores.settings.getState().completeOnboarding();
  const deps: AccountDeps = {
    backend,
    idToken: (provider) => Promise.resolve(ok({ provider, token: 'id-token' })),
    signOutNative: () => Promise.resolve(),
    stores,
    now: () => new Date(NOW),
    today: () => localDate('2027-01-11'),
    sync: createSyncEngine({
      backend,
      stores,
      now: () => new Date(NOW),
      timeZone: () => 'Asia/Yerevan',
      appVersion: '1.0.0',
      random: () => 0.5,
      timers: { set: () => 0, clear: () => {} },
    }),
  };
  const sentTo = (id: string) =>
    (servers.get(id)?.control.requests ?? []).flatMap((r) => r.results.map((x) => x.clientResultId));
  return {
    deps,
    stores,
    sentTo,
    as: (id: string) => (who = id),
    setOffline: (on: boolean) => (offline = on),
    add: (...rs: ReturnType<typeof savedLesson>[]) =>
      rs.forEach((r) => stores.progress.getState().addResult(r)),
  };
}

describe('signing in after learning without an account (D104)', () => {
  it('D104: a new account gets every saved lesson at once, with no note', async () => {
    const phone = await setup({ 'user-a': fresh() });
    phone.add(savedLesson(1, 10 * 24), savedLesson(2, 1));
    expect(await signIn(phone.deps, 'google', 'sign_up')).toEqual(ok('done'));
    expect(phone.stores.account.getState().savedLessonsNote).toBe(false);
    expect(phone.sentTo('user-a')).toEqual([uuid(1), uuid(2)]);
  });

  it('D104: an existing account with lessons older than 48 hours: the note first, then they go', async () => {
    const phone = await setup({ 'user-a': consented() });
    phone.add(savedLesson(1, 3 * 24), savedLesson(2, 1));
    expect(await signIn(phone.deps, 'apple', 'sign_in')).toEqual(ok('done'));
    expect(phone.stores.account.getState().savedLessonsNote).toBe(true);
    // Only the snapshot so far: no lesson left the phone before the note.
    expect(phone.sentTo('user-a')).toEqual([]);
    await sendSavedLessons(phone.deps);
    expect(phone.stores.account.getState().savedLessonsNote).toBe(false);
    expect(phone.sentTo('user-a')).toEqual([uuid(1), uuid(2)]);
  });

  it('D104: an existing account with only recent saved lessons: no note', async () => {
    const phone = await setup({ 'user-a': consented() });
    phone.add(savedLesson(1, 2));
    await signIn(phone.deps, 'google', 'sign_in');
    expect(phone.stores.account.getState().savedLessonsNote).toBe(false);
    expect(phone.sentTo('user-a')).toEqual([uuid(1)]);
  });

  it("D104, D63: sign out of A, learn without an account, sign in to B: A's lessons never go to B", async () => {
    const phone = await setup({ 'user-a': consented(), 'user-b': fresh() });
    // A signs in and finishes a lesson that can't be sent (offline); A's account then ends here.
    await signIn(phone.deps, 'google', 'sign_in');
    phone.setOffline(true);
    phone.add(savedLesson(1, 1));
    await phone.deps.sync.syncNow();
    await endAccountHere(phone.deps);
    // Without an account: a new lesson.
    phone.add(savedLesson(2, 1));
    // B signs up on this phone.
    phone.setOffline(false);
    phone.as('user-b');
    await signIn(phone.deps, 'google', 'sign_up');
    expect(phone.sentTo('user-b')).toEqual([uuid(2)]);
    expect(phone.sentTo('user-a')).toEqual([]);
    const byId = (n: number) =>
      phone.stores.progress.getState().results.find((r) => r.clientResultId === uuid(n));
    expect(byId(1)).toMatchObject({ owner: 'user-a', sync: 'local' });
    expect(byId(2)).toMatchObject({ owner: 'user-b', sync: 'accepted' });
    expect(unsavedFromOtherAccounts(phone.deps)).toBe(1);
  });

  it('D104, D59: after sign-out of A, lessons made without an account go to B only', async () => {
    const phone = await setup({ 'user-a': consented(), 'user-b': fresh() });
    await signIn(phone.deps, 'google', 'sign_in');
    phone.add(savedLesson(1, 1));
    await phone.deps.sync.syncNow();
    await signOut(phone.deps);
    phone.add(savedLesson(2, 1));
    phone.as('user-b');
    await signIn(phone.deps, 'google', 'sign_up');
    expect(phone.sentTo('user-a')).toEqual([uuid(1)]);
    expect(phone.sentTo('user-b')).toEqual([uuid(2)]);
  });
});
