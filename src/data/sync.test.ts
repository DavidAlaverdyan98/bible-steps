import { fakeSyncServer } from '@/api/testing';
import { summary } from '@/api/testingChallenges';
import { memoryKeyValue } from '@/data/keyValue';
import { tooFast } from '@/domain/pace.ts';
import { doneLessonIds, previewStreak } from '@/domain/preview.ts';
import { localDate } from '@/domain/time.ts';
import { ok } from '@/lib/result';
import { createAccountStore } from '@/state/account';
import { createProgressStore } from '@/state/progress';
import { createServerStore } from '@/state/server';
import { fakeResult, hydrated } from '@/state/testing';

import {
  backoffDelay,
  BATCH,
  createSyncEngine,
  MAX_RETRY_MS,
  MIN_RETRY_MS,
  problemOf,
  SYNC_TIMEOUT_MS,
  type SyncDeps,
} from './sync';
import { followSyncTriggers, whenBack } from './syncTriggers';

const NOW = new Date('2027-01-11T10:00:00.000Z');
const TODAY = localDate('2027-01-11');

/** Timers the test runs by hand: `due()` lists the planned delays, `fire()` runs them. */
function manualTimers() {
  const planned = new Map<number, { run: () => void; ms: number }>();
  let next = 1;
  return {
    timers: {
      set: (run: () => void, ms: number) => {
        planned.set(next, { run, ms });
        return next++;
      },
      clear: (handle: unknown) => {
        if (typeof handle === 'number') planned.delete(handle);
      },
    },
    due: () => [...planned.values()].map((t) => t.ms),
    fire: () => {
      const all = [...planned.values()];
      planned.clear();
      all.forEach((t) => t.run());
    },
  };
}

async function setup(opts: { consent?: boolean; isOnline?: () => Promise<boolean> } = {}) {
  const stores = {
    account: createAccountStore(memoryKeyValue()),
    progress: createProgressStore(memoryKeyValue()),
    server: createServerStore(memoryKeyValue()),
  };
  await Promise.all(Object.values(stores).map(hydrated));
  stores.account.getState().signedIn('user-1', null, opts.consent === false ? 'first' : 'none');
  const fake = fakeSyncServer(TODAY);
  const clock = manualTimers();
  const deps: SyncDeps = {
    backend: fake.backend,
    stores,
    now: () => NOW,
    timeZone: () => 'Asia/Yerevan',
    appVersion: '1.0.0',
    random: () => 0.5,
    timers: clock.timers,
    ...(opts.isOnline ? { isOnline: opts.isOnline } : {}),
  };
  const engine = createSyncEngine(deps);
  const finish = (id: string, more: Partial<Parameters<typeof fakeResult>[0]> = {}) =>
    stores.progress.getState().addResult(fakeResult({ clientResultId: id, ...more }));
  const syncOf = (id: string) =>
    stores.progress.getState().results.find((r) => r.clientResultId === id)?.sync;
  return { stores, fake, clock, engine, finish, syncOf };
}

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('sync engine', () => {
  it('D64: the first sync gets the whole review queue, later ones only what changed', async () => {
    const { stores, fake, engine, finish } = await setup();
    finish('3b2c7a8e-0000-4000-8000-00000000000a', { wrongExerciseIds: ['sb-1-01-e2'] });
    await engine.syncNow();
    expect(fake.control.requests[0]?.reviewCursor).toBeUndefined();
    expect(stores.server.getState().review).toEqual({
      cursor: 1,
      items: [
        {
          exerciseId: 'sb-1-01-e2',
          courseId: 'simple-bible',
          lessonId: 'sb-1-01',
          level: 1,
          dueDate: '2027-01-12',
        },
      ],
    });
    finish('3b2c7a8e-0000-4000-8000-00000000000b', {
      lessonId: 'sb-1-02',
      wrongExerciseIds: ['sb-1-02-e1'],
    });
    await engine.syncNow();
    expect(fake.control.requests[1]?.reviewCursor).toBe(1);
    expect(stores.server.getState().review?.items.map((i) => i.exerciseId)).toEqual([
      'sb-1-01-e2',
      'sb-1-02-e1',
    ]);
    expect(stores.server.getState().review?.cursor).toBe(2);
  });

  it('R29, R31: offline, a lesson waits; back online it is accepted and the snapshot saved', async () => {
    const { stores, fake, clock, engine, finish, syncOf } = await setup();
    finish('a');
    fake.control.failures.push({ kind: 'offline' });
    expect((await engine.syncNow()).ok).toBe(false);
    expect(syncOf('a')).toBe('pending');
    expect(stores.server.getState().status).toBe('waiting');
    expect(clock.due()).toEqual([MIN_RETRY_MS]);

    clock.fire(); // the retry, now online
    await settle();
    expect(syncOf('a')).toBe('accepted');
    expect(stores.server.getState()).toMatchObject({
      status: 'idle',
      lastSyncAt: NOW.toISOString(),
    });
    expect(stores.server.getState().snapshot?.todayMinutes).toBe(4);
    expect(clock.due()).toEqual([]);
  });

  it('R29: retry after errors: 1 s, then longer each time, at most 5 min, with jitter', () => {
    expect(backoffDelay(0, () => 0)).toBe(MIN_RETRY_MS);
    expect(backoffDelay(0, () => 1)).toBe(MIN_RETRY_MS);
    expect([backoffDelay(3, () => 0), backoffDelay(3, () => 1)]).toEqual([4_000, 8_000]);
    expect(backoffDelay(30, () => 1)).toBe(MAX_RETRY_MS);
    expect(backoffDelay(30, () => 0)).toBe(MAX_RETRY_MS / 2);
  });

  it('R29: retry after errors: each failure waits longer; a success starts over', async () => {
    const { fake, clock, engine, finish, syncOf } = await setup();
    finish('a');
    fake.control.failures.push(
      { kind: 'server', status: 503 },
      { kind: 'offline' },
      { kind: 'server' },
    );
    await engine.syncNow();
    const delays = [clock.due()[0]];
    for (let i = 0; i < 2; i++) {
      clock.fire();
      await settle();
      delays.push(clock.due()[0]);
    }
    // random() is 0.5: three quarters of 1, 2 and 4 seconds (never under 1 s).
    expect(delays).toEqual([1_000, 1_500, 3_000]);
    clock.fire();
    await settle();
    expect(syncOf('a')).toBe('accepted');
    // Next trouble starts again from 1 s.
    finish('b');
    fake.control.failures.push({ kind: 'offline' });
    await engine.syncNow();
    expect(clock.due()).toEqual([1_000]);
  });

  it('R29: retry after errors: a refused request is not retried', async () => {
    const { stores, fake, clock, engine, finish } = await setup();
    finish('a');
    fake.control.failures.push({ kind: 'server', status: 400 });
    await engine.syncNow();
    expect([clock.due(), stores.server.getState().status]).toEqual([[], 'idle']);
  });

  it('D100: a refused sync keeps the result waiting and says it was refused', async () => {
    const { stores, fake, engine, finish, syncOf } = await setup();
    finish('a');
    fake.control.failures.push({ kind: 'server', status: 403, code: 'consent_required' });
    await engine.syncNow();
    expect(stores.server.getState().problem).toBe('refused');
    expect(syncOf('a')).toBe('pending');
    // The next sync that works sends it and clears the problem.
    await engine.syncNow();
    expect([syncOf('a'), stores.server.getState().problem]).toEqual(['accepted', null]);
  });

  it('D100: no answer is offline only when the phone has no network', async () => {
    const online = await setup({ isOnline: async () => true });
    online.finish('a');
    online.fake.control.failures.push({ kind: 'offline' });
    await online.engine.syncNow();
    expect(online.stores.server.getState()).toMatchObject({
      status: 'waiting',
      problem: 'unreachable',
    });

    const offline = await setup({ isOnline: async () => false });
    offline.finish('a');
    offline.fake.control.failures.push({ kind: 'offline' });
    await offline.engine.syncNow();
    expect(offline.stores.server.getState().problem).toBe('offline');
  });

  it('D100: each kind of failure has its reason', async () => {
    const online = async () => true;
    const failing = async () => {
      throw new Error('no network state');
    };
    expect(await problemOf({ kind: 'offline' })).toBe('offline');
    expect(await problemOf({ kind: 'offline' }, online)).toBe('unreachable');
    expect(await problemOf({ kind: 'offline' }, failing)).toBe('offline');
    expect(await problemOf({ kind: 'server', status: 503 })).toBe('server');
    expect(await problemOf({ kind: 'server', status: 429 })).toBe('server');
    expect(await problemOf({ kind: 'server' })).toBe('server');
    expect(await problemOf({ kind: 'server', status: 400 })).toBe('refused');
    expect(await problemOf({ kind: 'server', status: 403 })).toBe('refused');
    expect(await problemOf({ kind: 'invalid_reply' })).toBe('refused');
    expect(await problemOf({ kind: 'unauthorized' })).toBe('signed_out');
  });

  it('D13: the same result sent twice counts once', async () => {
    const { fake, engine, finish, syncOf } = await setup();
    finish('a');
    // The server saves the lesson but the reply is lost on the way back.
    fake.control.loseNextReply = true;
    await engine.syncNow();
    expect(syncOf('a')).toBe('pending');
    await engine.syncNow();
    expect(fake.control.requests.map((r) => r.results.map((x) => x.clientResultId))).toEqual([
      ['a'],
      ['a'],
    ]);
    expect(syncOf('a')).toBe('accepted');
    expect(fake.minutesOn('2027-01-11')).toBe(4);
  });

  it('R29: the server corrects the streak, and the numbers just follow it', async () => {
    const { stores, fake, engine, finish } = await setup();
    const streakNow = () => {
      const snapshot = stores.server.getState().snapshot;
      if (!snapshot) throw new Error('no snapshot');
      const s = previewStreak(snapshot, stores.progress.getState().results, TODAY);
      return s.ok ? s.value.current : -1;
    };
    await engine.syncNow(); // the app-open call: nothing done yet
    finish('a', { estMinutes: 10 });
    expect(streakNow()).toBe(1); // the preview counts the unsent lesson
    // The server doesn't count it for a reason the phone can't see, e.g. the hourly limit with
    // another phone's lessons (D11: progress only, no minutes).
    fake.control.decide = () => 'progress_only';
    await engine.syncNow();
    expect(streakNow()).toBe(0);
    // And a correction from elsewhere (another phone) just replaces the numbers.
    fake.control.streak = { current: 12, longest: 30 };
    await engine.syncNow();
    expect(streakNow()).toBe(12);
  });

  it.each([
    ['just under the limit', 29, 0],
    ['exactly at the limit', 30, 1],
  ])(
    'R30, D71: a lesson %s keeps the same streak after a sync and a goal change',
    async (_name, seconds, streak) => {
      const { stores, fake, engine, finish, syncOf } = await setup();
      const streakNow = () => {
        const snapshot = stores.server.getState().snapshot;
        if (!snapshot) throw new Error('no snapshot');
        const s = previewStreak(snapshot, stores.progress.getState().results, TODAY);
        return s.ok ? s.value.current : -1;
      };
      // The fake server judges with the same rule as the real one (6 exercises: 30 seconds).
      fake.control.decide = (r) => (tooFast(r) ? 'progress_only' : 'accepted');
      await engine.syncNow(); // the app-open call: nothing done yet
      const finishedAt = '2027-01-11T08:04:00.000Z';
      finish('a', {
        finishedAt,
        startedAt: new Date(Date.parse(finishedAt) - seconds * 1000).toISOString(),
      });
      const seen = [streakNow()];
      await engine.syncNow();
      expect(syncOf('a')).toBe(streak === 0 ? 'progress_only' : 'accepted');
      seen.push(streakNow());
      // A profile change: the goal goes to 15 minutes, and the next reply carries it.
      fake.control.goal = 15;
      await engine.syncNow();
      expect(stores.server.getState().snapshot?.dailyGoal).toBe(15);
      seen.push(streakNow());
      expect(seen).toEqual([streak, streak, streak]);
    },
  );

  it('R29: a reply that never comes times out as offline and is retried', async () => {
    const { stores, fake, clock, engine, finish, syncOf } = await setup();
    finish('a');
    fake.control.hold = true;
    const sync = engine.syncNow();
    await settle();
    expect(clock.due()).toEqual([SYNC_TIMEOUT_MS]);
    clock.fire();
    expect(await sync).toEqual({ ok: false, error: { kind: 'offline' } });
    expect([stores.server.getState().status, clock.due()]).toEqual(['waiting', [MIN_RETRY_MS]]);
    fake.release(); // the late reply is ignored
    await settle();
    expect(syncOf('a')).toBe('pending');
    clock.fire();
    await settle();
    expect(syncOf('a')).toBe('accepted');
  });

  it('R29: a token that expires between two batches is refreshed again', async () => {
    const { fake, engine, finish } = await setup();
    for (let i = 0; i < 60; i++) {
      finish(`r-${String(i).padStart(2, '0')}`, {
        finishedAt: new Date(NOW.getTime() - 600_000 + i * 1000).toISOString(),
      });
    }
    fake.control.failures.push({ kind: 'unauthorized' });
    await engine.syncNow();
    fake.control.failures.push({ kind: 'unauthorized' });
    for (let i = 60; i < 120; i++) {
      finish(`r-${i}`, { finishedAt: new Date(NOW.getTime() - 300_000 + i * 1000).toISOString() });
    }
    expect((await engine.syncNow()).ok).toBe(true);
    expect(fake.control.refreshes).toBe(2);
  });

  it('D11: a rejected result is removed, rolls back its unlock and leaves a note', async () => {
    const { stores, fake, engine, finish } = await setup();
    finish('a', { lessonId: 'sb-1-01' });
    finish('b', { lessonId: 'sb-1-02', finishedAt: '2027-01-11T08:30:00.000Z' });
    const done = () =>
      doneLessonIds(
        stores.server.getState().snapshot,
        stores.progress.getState().results,
        'simple-bible',
      );
    expect(done()).toEqual(['sb-1-01', 'sb-1-02']); // the preview before the sync
    fake.control.decide = (r) => (r.lessonId === 'sb-1-02' ? 'rejected' : 'accepted');
    await engine.syncNow();
    expect(done()).toEqual(['sb-1-01']);
    expect(stores.progress.getState().rejected).toEqual([
      { lessonId: 'sb-1-02', localDate: '2027-01-11', flags: ['locked'] },
    ]);
  });

  it('D13: two quick finishes with one sync in flight: one more pass sends both', async () => {
    const { fake, engine, finish, syncOf } = await setup();
    finish('a');
    fake.control.hold = true;
    const first = engine.syncNow();
    await settle();
    finish('b', { finishedAt: '2027-01-11T09:00:00.000Z' });
    const second = engine.syncNow();
    finish('c', { finishedAt: '2027-01-11T09:10:00.000Z' });
    const third = engine.syncNow();
    expect(second).toBe(third); // one follow-up pass, not two
    fake.release();
    await first;
    fake.release();
    await second;
    expect(fake.control.requests.map((r) => r.results.map((x) => x.clientResultId))).toEqual([
      ['a'],
      ['b', 'c'],
    ]);
    expect(['a', 'b', 'c'].map(syncOf)).toEqual(['accepted', 'accepted', 'accepted']);
  });

  it('R29: batches of at most 50, oldest first', async () => {
    const { fake, engine, finish } = await setup();
    for (let i = 119; i >= 0; i--) {
      const at = new Date(NOW.getTime() - 3_600_000 + i * 1000).toISOString();
      finish(`r-${String(i).padStart(3, '0')}`, { finishedAt: at });
    }
    await engine.syncNow();
    const sent = fake.control.requests.map((r) => r.results.map((x) => x.clientResultId));
    expect(sent.map((b) => b.length)).toEqual([BATCH, BATCH, 20]);
    expect(sent.flat()).toEqual([...sent.flat()].sort());
  });

  it('R29: on 401 the session is refreshed once, then the sync goes through', async () => {
    const { fake, engine, finish, syncOf } = await setup();
    finish('a');
    fake.control.failures.push({ kind: 'unauthorized' });
    await engine.syncNow();
    expect([fake.control.refreshes, syncOf('a')]).toEqual([1, 'accepted']);
  });

  it('R29: a session that cannot be refreshed stops without retrying', async () => {
    const { fake, clock, engine, finish } = await setup();
    finish('a');
    fake.control.failures.push({ kind: 'unauthorized' }, { kind: 'unauthorized' });
    fake.control.refreshWorks = false;
    expect(await engine.syncNow()).toEqual({ ok: false, error: { kind: 'unauthorized' } });
    expect([fake.control.refreshes, clock.due()]).toEqual([1, []]);
  });

  it('D63: a refresh that fails for a rate limit is retried later, not taken as signed out', async () => {
    const { fake, clock, engine, finish } = await setup();
    finish('a');
    fake.control.failures.push({ kind: 'unauthorized' });
    fake.control.refreshFailure = { kind: 'server' };
    expect(await engine.syncNow()).toEqual({ ok: false, error: { kind: 'server' } });
    expect(clock.due()).toHaveLength(1);
  });

  it('R27: nothing is sent before consent', async () => {
    const { fake, engine, finish } = await setup({ consent: false });
    finish('a');
    await engine.syncNow();
    expect(fake.control.requests).toEqual([]);
  });

  it('D60: synced results older than 60 days are pruned after a sync', async () => {
    const { stores, engine, finish } = await setup();
    stores.progress.getState().addResult(
      fakeResult({
        clientResultId: 'old',
        sync: 'accepted',
        finishedAt: '2026-10-01T08:00:00.000Z',
      }),
    );
    finish('a');
    await engine.syncNow();
    expect(stores.progress.getState().results.map((r) => r.clientResultId)).toEqual(['a']);
  });

  it('D59: after sign-out a late reply is not saved', async () => {
    const { stores, fake, engine, finish } = await setup();
    finish('a');
    fake.control.hold = true;
    const sync = engine.syncNow();
    await settle();
    stores.account.getState().resetAll();
    fake.release();
    await sync;
    expect(stores.server.getState().snapshot).toBeNull();
  });
});

describe('sync triggers', () => {
  it('R29: a finished lesson, the app coming to the front and the network coming back each sync', async () => {
    const { stores } = await setup();
    const request = jest.fn();
    let foreground = () => {};
    let network = () => {};
    const stop = followSyncTriggers({ request }, stores.progress, {
      onForeground: (run) => {
        foreground = run;
        return () => {};
      },
      onNetworkBack: (run) => {
        network = run;
        return () => {};
      },
    });
    stores.progress.getState().addResult(fakeResult());
    expect(request).toHaveBeenCalledTimes(1);
    // Saving verdicts is not a new lesson.
    stores.progress.getState().markLocalPending('user-1');
    expect(request).toHaveBeenCalledTimes(1);
    foreground();
    network();
    expect(request).toHaveBeenCalledTimes(3);
    stop();
    stores.progress.getState().addResult(fakeResult({ clientResultId: 'b' }));
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('R31: only a change from offline to online counts as the network coming back', () => {
    const run = jest.fn();
    const listen = whenBack(run);
    listen({ isConnected: true, isInternetReachable: true }); // first news: online
    listen({ isConnected: true, isInternetReachable: true });
    listen({ isConnected: false });
    listen({ isConnected: true, isInternetReachable: false });
    listen({ isConnected: true });
    expect(run).toHaveBeenCalledTimes(2);
  });
});

describe('challenges in the sync reply (D78)', () => {
  it('D78: the summaries go to memory, never into the saved snapshot', async () => {
    const { stores, fake } = await setup();
    const seen: string[][] = [];
    const challenge = summary();
    const engine = createSyncEngine({
      backend: {
        ...fake.backend,
        async sync(request) {
          const reply = await fake.backend.sync(request);
          return reply.ok
            ? ok({ ...reply.value, state: { ...reply.value.state, challenges: [challenge] } })
            : reply;
        },
      },
      stores,
      now: () => NOW,
      timeZone: () => 'Asia/Yerevan',
      appVersion: '1.0.0',
      random: () => 0.5,
      timers: manualTimers().timers,
      onChallenges: (list) => seen.push(list.map((c) => c.id)),
    });
    const outcome = await engine.syncNow();
    expect(outcome.ok).toBe(true);
    expect(seen).toEqual([['ch-1']]);
    expect(stores.server.getState().snapshot).not.toHaveProperty('challenges');
  });

  it('D78: a sync reply built before a local leave is ignored using the pre-request revision', async () => {
    const { stores, fake } = await setup();
    let rev = 0;
    let current = [summary({ id: 'ch-1' })];
    let releaseSync!: () => void;
    const entered = new Promise<void>((resolve) => {
      const orig = fake.backend.sync;
      fake.backend.sync = async (request) => {
        resolve();
        await new Promise<void>((done) => {
          releaseSync = done;
        });
        const reply = await orig(request);
        return reply.ok
          ? ok({
              ...reply.value,
              state: { ...reply.value.state, challenges: [summary({ id: 'ch-1' })] },
            })
          : reply;
      };
    });
    const engine = createSyncEngine({
      backend: fake.backend,
      stores,
      now: () => NOW,
      timeZone: () => 'Asia/Yerevan',
      appVersion: '1.0.0',
      random: () => 0.5,
      timers: manualTimers().timers,
      challengesRevision: () => rev,
      onChallenges: (list, startedAt) => {
        if (startedAt === undefined || startedAt === rev) current = list;
      },
    });
    const inFlight = engine.syncNow();
    await entered;
    // User leaves ch-1 locally while the sync request is in flight.
    current = [];
    rev += 1;
    releaseSync();
    await inFlight;
    expect(current).toEqual([]);
  });
});
