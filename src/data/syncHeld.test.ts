import { fakeSyncServer } from '@/api/testing';
import type { Backend } from '@/api/backend';
import { memoryKeyValue } from '@/data/keyValue';
import { SPLIT_CALL_LIMIT } from '@/domain/config.ts';
import { completedOnServer, lessonToRedo } from '@/domain/syncOrder.ts';
import { localDate } from '@/domain/time.ts';
import type { SessionResult } from '@/domain/types.ts';
import { createAccountStore } from '@/state/account';
import { createProgressStore } from '@/state/progress';
import { createServerStore } from '@/state/server';
import { fakeResult, hydrated } from '@/state/testing';

import { createSyncEngine } from './sync';

/* D101: one result the server can't read never blocks the others, never gets lost and never
   counts twice. Each phone has its own saved stores; phones can share one fake server. */

const START = Date.parse('2027-01-11T10:00:00.000Z');
const HOUR = 3_600_000;
const ORDER = ['sb-1-01', 'sb-1-02', 'sb-1-03', 'sb-1-04', 'sb-1-05'];
type Fake = ReturnType<typeof fakeSyncServer>;
type SyncBackend = Pick<Backend, 'sync' | 'refreshSession'>;

/** A result id from a number, so tests can name them. */
const uuid = (n: number) => `3b2c7a8e-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** Lesson `lesson` (1-based) of Simple Bible, finished `minute` minutes after 08:00. */
function lesson(n: number, lessonNo: number, minute: number, more: Partial<SessionResult> = {}) {
  return fakeResult({
    clientResultId: uuid(n),
    lessonId: ORDER[lessonNo - 1] ?? 'sb-9-99',
    finishedAt: `2027-01-11T08:${String(minute).padStart(2, '0')}:00.000Z`,
    startedAt: `2027-01-11T07:${String(minute).padStart(2, '0')}:00.000Z`,
    ...more,
  });
}

/** A phone: saved stores (kept across a restart), a clock it shares with the test, an engine. */
async function phone(
  fake: Fake,
  opts: {
    kv?: ReturnType<typeof phoneKv>;
    appVersion?: string;
    wrap?: (b: SyncBackend) => SyncBackend;
  } = {},
) {
  const kv = opts.kv ?? phoneKv();
  const stores = {
    account: createAccountStore(kv.account),
    progress: createProgressStore(kv.progress),
    server: createServerStore(kv.server),
  };
  await Promise.all(Object.values(stores).map(hydrated));
  stores.account.getState().signedIn('user-1', null, 'none');
  const timers: { run: () => void; ms: number }[] = [];
  const engine = createSyncEngine({
    backend: opts.wrap ? opts.wrap(fake.backend) : fake.backend,
    stores,
    now: () => new Date(clock.now),
    timeZone: () => 'Asia/Yerevan',
    appVersion: opts.appVersion ?? '1.0.0',
    random: () => 0.5,
    timers: {
      set: (run, ms) => timers.push({ run, ms }),
      clear: () => {},
    },
  });
  const finish = (r: SessionResult) => stores.progress.getState().addResult(r);
  const result = (n: number) =>
    stores.progress.getState().results.find((r) => r.clientResultId === uuid(n));
  return { kv, stores, engine, finish, result, timers };
}

function phoneKv() {
  return { account: memoryKeyValue(), progress: memoryKeyValue(), server: memoryKeyValue() };
}

const clock = { now: START };
const sentIds = (fake: Fake) =>
  fake.control.requests.map((r) => r.results.map((x) => x.clientResultId));

beforeEach(() => {
  clock.now = START;
});

describe('D101: a result the server cannot read', () => {
  it('D101: a new server holds back the bad one alone; the rest are judged; nothing is lost', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.unreadable = (r) => r.clientResultId === uuid(2);
    const p = await phone(fake);
    p.finish(lesson(1, 1, 1));
    p.finish(lesson(2, 2, 2, { courseId: 'deeper-bible', lessonId: 'db-1-01' }));
    p.finish(
      fakeResult({
        clientResultId: uuid(3),
        kind: 'practice',
        lessonId: null,
        finishedAt: '2027-01-11T08:03:00.000Z',
        practiceAnswers: [{ exerciseId: 'sb-1-01-e2', correct: true }],
        exerciseCount: 1,
      }),
    );
    const out = await p.engine.syncNow();
    expect(out.ok).toBe(true);
    expect([p.result(1)?.sync, p.result(2)?.sync, p.result(3)?.sync]).toEqual([
      'accepted',
      'pending',
      'accepted',
    ]);
    expect(p.result(2)?.held).toEqual({
      appVersion: '1.0.0',
      lastTry: new Date(START).toISOString(),
      tries: 1,
    });
    // Its retry is planned for 6 hours later, while the app is open.
    expect(p.timers.map((t) => t.ms)).toContain(6 * HOUR);
  });

  it('D101: refused forever, three lessons wait behind it; done again, all are saved and the lesson counts once', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.lessonOrder = ORDER;
    fake.control.unreadable = (r) => r.clientResultId === uuid(1);
    const p = await phone(fake);
    p.finish(lesson(1, 1, 1));
    p.finish(lesson(2, 2, 2));
    p.finish(lesson(3, 3, 3));
    p.finish(lesson(4, 4, 4));
    await p.engine.syncNow();
    // Lessons 2–4 went with it but were deferred: not judged, so none could be locked and dropped.
    expect(fake.minutesOn('2027-01-11')).toBe(0);
    // Before the retry is due, a sync sends none of them again.
    await p.engine.syncNow();
    expect(
      sentIds(fake)
        .flat()
        .filter((id) => id === uuid(1)),
    ).toHaveLength(1);
    // The first retry, 6 hours later: still refused. Me now asks to do the lesson again.
    clock.now = START + 6 * HOUR;
    await p.engine.syncNow();
    expect(p.result(1)?.held?.tries).toBe(2);
    const done = completedOnServer(p.stores.progress.getState().results, []);
    expect(lessonToRedo(p.stores.progress.getState().results, done)?.clientResultId).toBe(uuid(1));
    // Done again: sent alone first, accepted; the held one closes; lessons 2–4 follow.
    clock.now = START + 7 * HOUR;
    p.finish(
      lesson(9, 1, 50, {
        finishedAt: new Date(clock.now).toISOString(),
        startedAt: new Date(clock.now - 5 * 60_000).toISOString(),
      }),
    );
    await p.engine.syncNow();
    expect(p.result(1)).toBeUndefined();
    expect([9, 2, 3, 4].map((n) => p.result(n)?.sync)).toEqual([
      'accepted',
      'accepted',
      'accepted',
      'accepted',
    ]);
    expect(sentIds(fake).at(-2)).toEqual([uuid(9)]);
    expect(sentIds(fake).at(-1)).toEqual([uuid(2), uuid(3), uuid(4)]);
    // The server counted lesson 1 once (the redo); the held one never reached it.
    const lesson1 = fake.control.requests
      .flatMap((r) => r.results)
      .filter((r) => r.lessonId === 'sb-1-01' && r.clientResultId !== uuid(1));
    expect(lesson1).toHaveLength(1);
  });

  it('D101: an old server: smaller uploads find the bad one; the good ones are saved', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.oldServer = true;
    fake.control.unreadable = (r) => r.clientResultId === uuid(3);
    const p = await phone(fake);
    // Different courses: nothing waits behind the bad one.
    for (const n of [1, 2, 3, 4, 5, 6])
      p.finish(lesson(n, 1, n, { courseId: `course-${n}`, lessonId: `c${n}-1-01` }));
    await p.engine.syncNow();
    expect([1, 2, 3, 4, 5, 6].map((n) => p.result(n)?.sync)).toEqual([
      'accepted',
      'accepted',
      'pending',
      'accepted',
      'accepted',
      'accepted',
    ]);
    expect(p.result(3)?.held?.tries).toBe(1);
    const refused = sentIds(fake).filter((ids) => ids.includes(uuid(3)));
    expect(refused.length).toBeLessThanOrEqual(SPLIT_CALL_LIMIT);
  });

  it('D101: the call limit: an old server refusing everything gets a bounded number of uploads, then waits', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.oldServer = true;
    fake.control.unreadable = () => true;
    const p = await phone(fake);
    for (let n = 1; n <= 50; n++)
      p.finish(lesson(n, 1, n % 60, { courseId: `course-${n}`, lessonId: `c${n}-1-01` }));
    const out = await p.engine.syncNow();
    expect(out.ok).toBe(false);
    const calls = fake.control.requests.length;
    expect(calls).toBeLessThanOrEqual(SPLIT_CALL_LIMIT + 1);
    // Every result is still on the phone, waiting for its retry.
    const results = () => p.stores.progress.getState().results;
    expect(results().filter((r) => r.sync === 'pending' && r.held)).toHaveLength(50);
    // Syncs before the retry send none of them again.
    await p.engine.syncNow();
    await p.engine.syncNow();
    expect(fake.control.requests.slice(calls).flatMap((r) => r.results)).toEqual([]);
    // At the retry, one more bounded round, then they wait again.
    clock.now = START + 6 * HOUR;
    await p.engine.syncNow();
    expect(fake.control.requests.length - calls).toBeLessThanOrEqual(2 + SPLIT_CALL_LIMIT + 1);
    expect(results().filter((r) => r.sync === 'pending')).toHaveLength(50);
  });

  it('D101: the app closed in the middle of splitting: nothing lost, nothing counted twice', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.oldServer = true;
    fake.control.unreadable = (r) => r.clientResultId === uuid(4);
    let calls = 0;
    // The second upload never answers: the app is closed while it waits.
    const first = await phone(fake, {
      wrap: (b) => ({
        ...b,
        sync: (req) => (++calls === 2 ? new Promise(() => {}) : b.sync(req)),
      }),
    });
    for (const n of [1, 2, 3, 4])
      first.finish(lesson(n, 1, n, { courseId: `course-${n}`, lessonId: `c${n}-1-01` }));
    void first.engine.syncNow();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toBe(2);
    // Started again from what was saved.
    const again = await phone(fake, { kv: first.kv });
    await again.engine.syncNow();
    expect([1, 2, 3, 4].map((n) => again.result(n)?.sync)).toEqual([
      'accepted',
      'accepted',
      'accepted',
      'pending',
    ]);
    expect(again.result(4)?.held).toBeDefined();
    expect(fake.minutesOn('2027-01-11')).toBe(3 * 4);
  });

  it('D101: two phones, one account: the lesson saved on the other phone closes the held one here', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.lessonOrder = ORDER;
    fake.control.unreadable = (r) => r.clientResultId === uuid(1);
    const a = await phone(fake);
    a.finish(lesson(1, 1, 1));
    a.finish(lesson(2, 2, 2));
    await a.engine.syncNow();
    expect(a.result(1)?.held).toBeDefined();
    expect(a.result(2)?.sync).toBe('pending');
    // The other phone does lesson 1, readable, and syncs.
    const b = await phone(fake);
    b.finish(lesson(11, 1, 30));
    await b.engine.syncNow();
    expect(b.result(11)?.sync).toBe('accepted');
    // Phone A learns it from the snapshot: the held one closes, lesson 2 is sent and unlocked.
    await a.engine.syncNow();
    expect(a.result(1)).toBeUndefined();
    expect(a.result(2)?.sync).toBe('accepted');
    expect(fake.minutesOn('2027-01-11')).toBe(2 * 4);
  });

  it('D101: after an app update a held result is tried again at once', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.unreadable = (r) => r.clientResultId === uuid(1);
    const before = await phone(fake);
    before.finish(lesson(1, 1, 1));
    await before.engine.syncNow();
    expect(before.result(1)?.held).toBeDefined();
    fake.control.unreadable = () => false;
    const updated = await phone(fake, { kv: before.kv, appVersion: '1.0.1' });
    await updated.engine.syncNow();
    expect(updated.result(1)?.sync).toBe('accepted');
    expect(updated.result(1)?.held).toBeUndefined();
  });
});
