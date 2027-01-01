import { fakeSyncServer } from '@/api/testing';
import type { Backend } from '@/api/backend';
import { memoryKeyValue } from '@/data/keyValue';
import { err } from '@/lib/result';
import { createAccountStore } from '@/state/account';
import { createProgressStore } from '@/state/progress';
import { createServerStore } from '@/state/server';
import { fakeResult, hydrated } from '@/state/testing';

import { BATCH, createSyncEngine } from './sync';

/* D104: weeks of lessons saved without an account go to the account that signs in: 50 at a time,
   each counted once (D13), and a sync stopped midway goes on later. */

type SyncBackend = Pick<Backend, 'sync' | 'refreshSession'>;
const uuid = (n: number) => `3b2c7a8e-0000-4000-8000-${String(n).padStart(12, '0')}`;
const LESSONS = 120;

function kv() {
  return { account: memoryKeyValue(), progress: memoryKeyValue(), server: memoryKeyValue() };
}

/** A phone with saved stores (kept across a restart) and its sync engine. */
async function phone(
  saved: ReturnType<typeof kv>,
  backend: SyncBackend,
  { signIn = true }: { signIn?: boolean } = {},
) {
  const stores = {
    account: createAccountStore(saved.account),
    progress: createProgressStore(saved.progress),
    server: createServerStore(saved.server),
  };
  await Promise.all(Object.values(stores).map(hydrated));
  if (signIn) stores.account.getState().signedIn('user-1', null, 'none');
  const engine = createSyncEngine({
    backend,
    stores,
    now: () => new Date('2027-01-11T10:00:00.000Z'),
    timeZone: () => 'Asia/Yerevan',
    appVersion: '1.0.0',
    random: () => 0.5,
    timers: { set: () => 0, clear: () => {} },
  });
  return { stores, engine };
}

/** Practice sessions saved without an account (Practice never waits behind a lesson). */
function savedWithoutAccount(n: number) {
  return Array.from({ length: n }, (_, i) =>
    fakeResult({
      clientResultId: uuid(i + 1),
      kind: 'practice',
      lessonId: null,
      finishedAt: new Date(Date.parse('2027-01-01T08:00:00.000Z') + i * 60_000).toISOString(),
    }),
  );
}

/** Lets the phone finish writing to its storage (as before a real app is closed). */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const sentIds = (fake: ReturnType<typeof fakeSyncServer>) =>
  fake.control.requests.flatMap((r) => r.results.map((x) => x.clientResultId));

describe('sync of lessons saved without an account (D104)', () => {
  it('D104, D13: stopped midway (offline, then the app closed), it goes on later; each counts once', async () => {
    const fake = fakeSyncServer();
    const saved = kv();
    let calls = 0;
    const flaky: SyncBackend = {
      ...fake.backend,
      sync: (request) => {
        calls += 1;
        return calls === 2 ? Promise.resolve(err({ kind: 'offline' as const })) : fake.backend.sync(request);
      },
    };
    const first = await phone(saved, flaky, { signIn: false });
    for (const r of savedWithoutAccount(LESSONS)) first.stores.progress.getState().addResult(r);
    first.stores.account.getState().signedIn('user-1', null, 'none');

    const outcome = await first.engine.syncNow();
    expect(outcome.ok).toBe(false);
    const judged = first.stores.progress.getState().results.filter((r) => r.sync === 'accepted');
    expect(judged).toHaveLength(BATCH);

    // The app is closed and opened again: the rest goes, the first 50 never again.
    await settle();
    const again = await phone(saved, fake.backend);
    const done = await again.engine.syncNow();
    expect(done.ok).toBe(true);
    const results = again.stores.progress.getState().results;
    expect(results.every((r) => r.sync === 'accepted' && r.owner === 'user-1')).toBe(true);
    const ids = sentIds(fake);
    expect(new Set(ids).size).toBe(LESSONS);
    expect(ids).toHaveLength(LESSONS);
  });

  it('D104, D13: a reply lost on the way sends the same lessons again; they count once', async () => {
    const fake = fakeSyncServer();
    const { stores, engine } = await phone(kv(), fake.backend, { signIn: false });
    for (const r of savedWithoutAccount(60)) stores.progress.getState().addResult(r);
    stores.account.getState().signedIn('user-1', null, 'none');
    fake.control.loseNextReply = true;
    await engine.syncNow();
    await engine.syncNow();
    expect(stores.progress.getState().results.every((r) => r.sync === 'accepted')).toBe(true);
    // 60 Practice sessions of 4 minutes on one day, counted once each.
    const snapshot = stores.server.getState().snapshot;
    expect(snapshot?.days.find((d) => d.date === '2027-01-11')?.minutes).toBe(60 * 4);
  });

  it('D104: while Home shows the note for an existing account, no lesson is sent', async () => {
    const fake = fakeSyncServer();
    const { stores, engine } = await phone(kv(), fake.backend);
    for (const r of savedWithoutAccount(3)) stores.progress.getState().addResult(r);
    stores.account.getState().setSavedLessonsNote(true);
    await engine.syncNow();
    // One call, for the snapshot only.
    expect(fake.control.requests.map((r) => r.results.length)).toEqual([0]);
    expect(stores.progress.getState().results.every((r) => r.sync === 'pending')).toBe(true);

    stores.account.getState().setSavedLessonsNote(false);
    await engine.syncNow();
    expect(stores.progress.getState().results.every((r) => r.sync === 'accepted')).toBe(true);
  });

  it('D104: the note is kept when the app restarts, and cleared at sign-out', async () => {
    const saved = kv();
    const fake = fakeSyncServer();
    const first = await phone(saved, fake.backend);
    first.stores.account.getState().setSavedLessonsNote(true);
    await settle();
    const restarted = await phone(saved, fake.backend, { signIn: false });
    expect(restarted.stores.account.getState().savedLessonsNote).toBe(true);
    restarted.stores.account.getState().resetAll();
    expect(restarted.stores.account.getState().savedLessonsNote).toBe(false);
  });
});
