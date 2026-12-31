import { fakeSyncServer } from '@/api/testing';
import { memoryKeyValue } from '@/data/keyValue';
import { lessonToRedo, refusedForTimeOnly } from '@/domain/syncOrder.ts';
import { localDate } from '@/domain/time.ts';
import type { SessionResult } from '@/domain/types.ts';
import { createAccountStore } from '@/state/account';
import { createProgressStore } from '@/state/progress';
import { createServerStore } from '@/state/server';
import { fakeResult, hydrated } from '@/state/testing';

import { createSyncEngine } from './sync';

/* D10: the phone never deletes a result because of its time. A server older than D10's change
   still rejects a fast clock (`future_clock`) or an unreadable time; the phone holds the result
   (D101) and sends it again later, and it counts once. */

const HOUR = 3_600_000;
const uuid = (n: number) => `3b2c7a8e-0000-4000-8000-${String(n).padStart(12, '0')}`;
const clock = { now: Date.parse('2027-01-11T10:00:00.000Z') };

async function phone(fake: ReturnType<typeof fakeSyncServer>) {
  const stores = {
    account: createAccountStore(memoryKeyValue()),
    progress: createProgressStore(memoryKeyValue()),
    server: createServerStore(memoryKeyValue()),
  };
  await Promise.all(Object.values(stores).map(hydrated));
  stores.account.getState().signedIn('user-1', null, 'none');
  const engine = createSyncEngine({
    backend: fake.backend,
    stores,
    now: () => new Date(clock.now),
    timeZone: () => 'Asia/Yerevan',
    appVersion: '1.0.0',
    random: () => 0.5,
    timers: { set: () => undefined, clear: () => undefined },
  });
  const result = (n: number) =>
    stores.progress.getState().results.find((r) => r.clientResultId === uuid(n));
  return { stores, engine, result };
}

/** A lesson whose times come from a phone clock `fastMinutes` ahead of the real time. */
function fastLesson(n: number, lessonId: string, fastMinutes: number): SessionResult {
  const finished = clock.now - 5 * 60_000 + fastMinutes * 60_000;
  return fakeResult({
    clientResultId: uuid(n),
    lessonId,
    startedAt: new Date(finished - 4 * 60_000).toISOString(),
    finishedAt: new Date(finished).toISOString(),
  });
}

describe('D10: a wrong phone clock never loses a lesson on the phone', () => {
  beforeEach(() => {
    clock.now = Date.parse('2027-01-11T10:00:00.000Z');
  });

  it('D10: an older server rejecting a fast clock: the result is held, not deleted', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.decide = () => 'rejected';
    fake.control.rejectFlags = () => ['future_clock'];
    const p = await phone(fake);
    p.stores.progress.getState().addResult(fastLesson(1, 'sb-1-01', 10));

    await p.engine.syncNow();

    expect(p.result(1)).toMatchObject({ sync: 'pending', held: { tries: 1 } });
    expect(p.stores.progress.getState().rejected).toEqual([]);
  });

  it('D10: an unreadable-time rejection is held too; two offline lessons both stay', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.decide = () => 'rejected';
    fake.control.rejectFlags = (r) =>
      r.clientResultId === uuid(1) ? ['future_clock'] : ['invalid_time'];
    const p = await phone(fake);
    p.stores.progress.getState().addResult(fastLesson(1, 'sb-1-01', 24 * 60));
    p.stores.progress.getState().addResult(fastLesson(2, 'sb-1-02', 24 * 60 + 1));

    await p.engine.syncNow();

    expect(p.result(1)?.sync).toBe('pending');
    expect(p.result(2)?.sync).toBe('pending');
  });

  it('D10, D13: the same refusal again keeps it held; Me then asks to do the lesson again', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.decide = () => 'rejected';
    fake.control.rejectFlags = () => ['future_clock'];
    const p = await phone(fake);
    p.stores.progress.getState().addResult(fastLesson(1, 'sb-1-01', 10));
    await p.engine.syncNow();

    // Retried after 6 hours: the old server answers its first verdict again (D13).
    clock.now += 7 * HOUR;
    await p.engine.syncNow();

    const held = p.result(1);
    expect(held).toMatchObject({ sync: 'pending', held: { tries: 2 } });
    expect(lessonToRedo(p.stores.progress.getState().results, new Set())?.clientResultId).toBe(
      uuid(1),
    );
  });

  it('D11: a rejection for another reason (locked) still removes the result', async () => {
    const fake = fakeSyncServer(localDate('2027-01-11'));
    fake.control.decide = () => 'rejected';
    fake.control.rejectFlags = () => ['future_clock', 'locked'];
    const p = await phone(fake);
    p.stores.progress.getState().addResult(fastLesson(1, 'sb-1-03', 10));

    await p.engine.syncNow();

    expect(p.result(1)).toBeUndefined();
  });
});

describe('refusedForTimeOnly', () => {
  it('D10: only a rejection whose flags are all about the time', () => {
    expect(refusedForTimeOnly({ status: 'rejected', flags: ['future_clock'] })).toBe(true);
    expect(refusedForTimeOnly({ status: 'rejected', flags: ['invalid_time'] })).toBe(true);
    expect(refusedForTimeOnly({ status: 'rejected', flags: ['future_clock', 'locked'] })).toBe(
      false,
    );
    expect(refusedForTimeOnly({ status: 'rejected', flags: [] })).toBe(false);
    expect(refusedForTimeOnly({ status: 'accepted', flags: ['future_clock'] })).toBe(false);
  });
});
