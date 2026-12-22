import type { ApiError, Backend, CourseAction, ServerCourses } from '@/api/backend';
import { memoryKeyValue } from '@/data/keyValue';
import { localDate } from '@/domain/time.ts';
import { err, ok } from '@/lib/result';
import { createAccountStore } from '@/state/account';
import { createLampChoiceStore } from '@/state/lampChoice';
import { createProgressStore } from '@/state/progress';
import { createServerStore } from '@/state/server';
import { createSettingsStore } from '@/state/settings';
import { fakeServerState, hydrated } from '@/state/testing';

import type { AccountDeps } from '../account/accountFlow';
import { changeCourse, followServerCourses, pushCourses } from './courseFlow';

const T1 = '2027-01-11T09:00:00.000Z';
const T2 = '2027-01-11T10:00:00.000Z';
const T3 = '2027-01-11T11:00:00.000Z';

/** One account's enrollments on a fake server, shared by the phones in a test. */
function fakeServer() {
  const rows = new Map<string, { active: boolean; addedAt: string }>();
  const progress = new Map<string, string[]>([['simple-bible', ['sb-1-01', 'sb-1-02']]]);
  const control = {
    failure: null as ApiError | null,
    sent: [] as [string, CourseAction][],
    at: T1,
  };
  const courses = (): ServerCourses =>
    [...rows].map(([courseId, r]) => ({
      courseId,
      active: r.active,
      addedAt: r.addedAt,
      currentLessonId: null,
      completedLessonIds: progress.get(courseId) ?? [],
    }));
  const enroll = (courseId: string, action: CourseAction) => {
    control.sent.push([courseId, action]);
    if (control.failure) return Promise.resolve(err(control.failure));
    const row = rows.get(courseId);
    if (action === 'add') {
      rows.set(courseId, { active: true, addedAt: row?.active ? row.addedAt : control.at });
    } else if (row) rows.set(courseId, { ...row, active: false });
    return Promise.resolve(ok(courses()));
  };
  return { enroll, courses, control };
}

/** A phone signed in to the fake server's account. */
async function phone(server: ReturnType<typeof fakeServer>, signedIn = true) {
  const stores = {
    account: createAccountStore(memoryKeyValue()),
    progress: createProgressStore(memoryKeyValue()),
    settings: createSettingsStore(memoryKeyValue()),
    server: createServerStore(memoryKeyValue()),
    lamps: createLampChoiceStore(memoryKeyValue()),
  };
  await Promise.all(Object.values(stores).map(hydrated));
  if (signedIn) stores.account.getState().signedIn('user-1', null, 'none');
  const unused = () => Promise.reject(new Error('not used'));
  const backend: Backend = {
    currentUser: unused,
    signIn: unused,
    signOut: unused,
    readProfile: unused,
    updateProfile: unused,
    deleteAccount: unused,
    refreshSession: unused,
    sync: () =>
      Promise.resolve(ok({ verdicts: [], state: fakeServerState({ courses: server.courses() }) })),
    enroll: server.enroll,
  };
  const deps: AccountDeps = {
    backend,
    idToken: unused,
    signOutNative: () => Promise.resolve(),
    stores,
    sync: {
      syncNow: async () => {
        const reply = await backend.sync({
          timeZone: 'Asia/Yerevan',
          appVersion: '1',
          results: [],
        });
        if (reply.ok) stores.server.getState().saveSnapshot(reply.value.state, T3);
        return reply;
      },
      reset: () => {},
    },
    now: () => new Date(T1),
    today: () => localDate('2027-01-11'),
  };
  const mine = () =>
    stores.settings.getState().activeCourses.map((c) => [c.courseId, c.active, c.addedAt]);
  return { deps, stores, mine };
}

describe('adding and removing courses', () => {
  it('R5: signed out, a course is added and removed on this phone only', async () => {
    const server = fakeServer();
    const p = await phone(server, false);
    await changeCourse(p.stores, p.deps, 'simple-bible', 'add', T1);
    await changeCourse(p.stores, p.deps, 'deeper-bible', 'add', T2);
    await changeCourse(p.stores, p.deps, 'simple-bible', 'remove', T3);
    expect(p.mine()).toEqual([
      ['simple-bible', false, T1],
      ['deeper-bible', true, T2],
    ]);
    expect(server.control.sent).toEqual([]);
  });

  it('R5, R29: signed in, the change is sent and the server answer wins', async () => {
    const server = fakeServer();
    const p = await phone(server);
    await changeCourse(p.stores, p.deps, 'simple-bible', 'add', T2);
    expect(server.control.sent).toEqual([['simple-bible', 'add']]);
    // The server dates the add itself.
    expect(p.mine()).toEqual([['simple-bible', true, T1]]);
    expect(p.stores.account.getState().coursesToSend).toEqual([]);
  });

  it('R5: offline, changes wait; the last change of a course is the one sent', async () => {
    const server = fakeServer();
    const p = await phone(server);
    server.control.failure = { kind: 'offline' };
    await changeCourse(p.stores, p.deps, 'deeper-bible', 'add', T1);
    await changeCourse(p.stores, p.deps, 'deeper-bible', 'remove', T2);
    expect(p.mine()).toEqual([['deeper-bible', false, T1]]);
    expect(p.stores.account.getState().coursesToSend).toEqual([
      { courseId: 'deeper-bible', action: 'remove' },
    ]);
    server.control.failure = null;
    server.control.sent = [];
    await pushCourses(p.deps);
    expect(server.control.sent).toEqual([['deeper-bible', 'remove']]);
    expect(p.stores.account.getState().coursesToSend).toEqual([]);
  });

  it('a course the server does not know is not sent again', async () => {
    const server = fakeServer();
    const p = await phone(server);
    server.control.failure = { kind: 'server', status: 404, code: 'unknown_course' };
    await changeCourse(p.stores, p.deps, 'not-published', 'add', T1);
    expect(p.stores.account.getState().coursesToSend).toEqual([]);
    expect(p.mine()).toEqual([['not-published', true, T1]]);
  });

  it('R5: adding, removing and adding again keeps the progress, on both phones', async () => {
    const server = fakeServer();
    const a = await phone(server);
    const b = await phone(server);
    const stopB = followServerCourses(b.deps);

    await changeCourse(a.stores, a.deps, 'simple-bible', 'add', T1);
    await b.deps.sync.syncNow();
    expect(b.mine()).toEqual([['simple-bible', true, T1]]);

    await changeCourse(a.stores, a.deps, 'simple-bible', 'remove', T2);
    await b.deps.sync.syncNow();
    expect(b.mine()).toEqual([['simple-bible', false, T1]]);
    // The progress stays on the server (and in the snapshot) while the course is removed.
    expect(b.stores.server.getState().snapshot?.courses[0]?.completedLessonIds).toEqual([
      'sb-1-01',
      'sb-1-02',
    ]);

    server.control.at = T3;
    await changeCourse(b.stores, b.deps, 'simple-bible', 'add', T3);
    await a.deps.sync.syncNow(); // phone A doesn't follow snapshots here: apply them by hand
    const snapshot = a.stores.server.getState().snapshot;
    a.stores.settings.getState().applyServerCourses(snapshot?.courses ?? [], []);
    for (const p of [a, b]) expect(p.mine()).toEqual([['simple-bible', true, T3]]);
    expect(b.stores.server.getState().snapshot?.courses[0]?.completedLessonIds).toHaveLength(2);
    stopB();
  });

  it('R29: a snapshot does not undo a change still waiting to be sent', async () => {
    const server = fakeServer();
    const p = await phone(server);
    await changeCourse(p.stores, p.deps, 'simple-bible', 'add', T1);
    const stop = followServerCourses(p.deps);
    server.control.failure = { kind: 'offline' };
    await changeCourse(p.stores, p.deps, 'simple-bible', 'remove', T2);
    await p.deps.sync.syncNow(); // the server still says active
    expect(p.mine()).toEqual([['simple-bible', false, T1]]);
    stop();
  });

  it('D59: signing out while enroll is in flight never writes old courses into cleared settings', async () => {
    const server = fakeServer();
    const p = await phone(server);
    let finishEnroll!: () => void;
    const entered = new Promise<void>((resolve) => {
      p.deps.backend.enroll = (courseId, action) =>
        new Promise((done) => {
          finishEnroll = () => done(server.enroll(courseId, action));
          resolve();
        });
    });
    const pending = changeCourse(p.stores, p.deps, 'simple-bible', 'add', T1);
    await entered;
    // User signs out while the request is still in flight.
    p.stores.account.getState().resetAll();
    p.stores.settings.getState().resetAll();
    finishEnroll();
    await pending;
    expect(p.mine()).toEqual([]);
  });

  it('R5: an expired token on enroll refreshes once and retries', async () => {
    const server = fakeServer();
    const p = await phone(server);
    let attempts = 0;
    let refreshes = 0;
    p.deps.backend.refreshSession = () => {
      refreshes++;
      return Promise.resolve(ok(true as const));
    };
    p.deps.backend.enroll = (courseId, action) => {
      attempts++;
      if (attempts === 1) return Promise.resolve(err({ kind: 'unauthorized' }));
      return server.enroll(courseId, action);
    };
    await changeCourse(p.stores, p.deps, 'simple-bible', 'add', T1);
    expect([refreshes, attempts]).toEqual([1, 2]);
    expect(p.stores.account.getState().coursesToSend).toEqual([]);
    expect(p.mine()).toEqual([['simple-bible', true, T1]]);
  });
});
