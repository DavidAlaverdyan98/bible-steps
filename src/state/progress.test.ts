import { memoryKeyValue } from '@/data/keyValue';

import { hasFailed } from './hydrationErrors';
import { createProgressStore, PROGRESS_VERSION } from './progress';
import { fakeResult, hydrated } from './testing';

/** A store on `kv`, loaded: what the app sees after a restart. */
async function open(kv = memoryKeyValue()) {
  const store = createProgressStore(kv);
  await hydrated(store);
  return store;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('progress store', () => {
  it('D101: a held result survives a restart; closing removes only held waiting ones', async () => {
    const kv = memoryKeyValue();
    const first = await open(kv);
    first.getState().addResult(fakeResult({ sync: 'pending' }));
    first
      .getState()
      .addResult(fakeResult({ clientResultId: 'id-2', lessonId: 'sb-1-02', sync: 'pending' }));
    first
      .getState()
      .holdResults([fakeResult().clientResultId], '2027-01-11T10:00:00.000Z', '1.0.0');
    await flush();
    const reopened = await open(kv);
    const [held, other] = reopened.getState().results;
    expect(held?.held).toEqual({
      appVersion: '1.0.0',
      lastTry: '2027-01-11T10:00:00.000Z',
      tries: 1,
    });
    expect(other?.held).toBeUndefined();
    reopened.getState().closeResults([fakeResult().clientResultId, 'id-2']);
    expect(reopened.getState().results.map((r) => r.clientResultId)).toEqual(['id-2']);
  });

  it('D101: a held result judged at last is no longer held', async () => {
    const store = await open();
    store.getState().addResult(fakeResult({ sync: 'pending' }));
    store
      .getState()
      .holdResults([fakeResult().clientResultId], '2027-01-11T10:00:00.000Z', '1.0.0');
    store
      .getState()
      .applyVerdicts([
        { clientResultId: fakeResult().clientResultId, status: 'accepted', flags: [] },
      ]);
    expect(store.getState().results[0]).toMatchObject({ sync: 'accepted' });
    expect(store.getState().results[0]?.held).toBeUndefined();
  });

  it('R8, D31: results added are still there after a restart', async () => {
    const kv = memoryKeyValue();
    const first = await open(kv);
    first.getState().addResult(fakeResult());
    first.getState().addResult(fakeResult({ clientResultId: 'id-2', lessonId: 'sb-1-02' }));
    await flush();
    const reopened = await open(kv);
    expect(reopened.getState().results.map((r) => r.lessonId)).toEqual(['sb-1-01', 'sb-1-02']);
    expect(JSON.parse(kv.snapshot().progress ?? '').version).toBe(PROGRESS_VERSION);
  });

  it('D31: a failed offline write can retry the same result and survive restart', async () => {
    const kv = memoryKeyValue();
    const write = jest.spyOn(kv, 'setItem').mockRejectedValueOnce(new Error('disk'));
    const store = await open(kv);
    store.getState().addResult(fakeResult());
    await flush();
    expect(store.disk.getState().failed).toBe(true);
    expect(kv.snapshot().progress).toBeUndefined();
    await store.disk.getState().retry();
    expect(store.disk.getState().failed).toBe(false);
    expect(write).toHaveBeenCalledTimes(2);
    expect((await open(kv)).getState().results).toEqual([fakeResult()]);
  });

  it('D13: a delayed retry cannot overwrite a newer result or a reset', async () => {
    const kv = memoryKeyValue();
    const original = kv.setItem;
    let release = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    jest
      .spyOn(kv, 'setItem')
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementationOnce(async (key, value) => {
        await pending;
        await original(key, value);
      });
    const store = await open(kv);
    store.getState().addResult(fakeResult());
    await flush();
    const retry = store.disk.getState().retry();
    store.getState().addResult(fakeResult({ clientResultId: 'second' }));
    store.getState().resetAll();
    release();
    await retry;
    await flush();
    expect((await open(kv)).getState().results).toEqual([]);
  });

  it('D13: a result with a clientResultId already saved is ignored', async () => {
    const store = await open();
    store.getState().addResult(fakeResult());
    store.getState().addResult(fakeResult({ mistakes: 9 }));
    expect(store.getState().results).toHaveLength(1);
    expect(store.getState().results[0]?.mistakes).toBe(1);
  });

  it('D31: resetAll deletes every result, also after a restart', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().addResult(fakeResult());
    store.getState().resetAll();
    await flush();
    expect((await open(kv)).getState().results).toEqual([]);
  });

  it('D31: a version-0 snapshot migrates without losing a result', async () => {
    const { sync: _sync, ...oldShape } = fakeResult();
    const v0 = {
      state: { results: [oldShape, { ...oldShape, clientResultId: 'id-2' }] },
      version: 0,
    };
    const kv = memoryKeyValue({ progress: JSON.stringify(v0) });
    const store = await open(kv);
    // Saved before the old lessons were replaced: they also move to the retired ID (D94).
    const retired = { lessonId: 'sb-1-01.old', wrongExerciseIds: [] };
    expect(store.getState().results).toEqual([
      fakeResult(retired),
      fakeResult({ clientResultId: 'id-2', ...retired }),
    ]);
    await flush();
    expect(JSON.parse(kv.snapshot().progress ?? '').version).toBe(PROGRESS_VERSION);
  });

  it('D94: a version-1 snapshot moves old results to the retired ID; the rest stay', async () => {
    const old = fakeResult({ sync: 'accepted' });
    const newLesson = fakeResult({ clientResultId: 'new', exerciseCount: 5 });
    const later = fakeResult({ clientResultId: 'later', lessonId: 'sb-4-01' });
    const practice = fakeResult({ clientResultId: 'p', kind: 'practice', lessonId: null });
    const v1 = { state: { results: [old, newLesson, later, practice], rejected: [] }, version: 1 };
    const kv = memoryKeyValue({ progress: JSON.stringify(v1) });
    const store = await open(kv);
    expect(store.getState().results).toEqual([
      { ...old, lessonId: 'sb-1-01.old', wrongExerciseIds: [] },
      newLesson,
      later,
      practice,
    ]);
  });

  it('D94: it runs once: opening the app again renames nothing', async () => {
    const kv = memoryKeyValue({
      progress: JSON.stringify({ state: { results: [fakeResult()] }, version: 1 }),
    });
    const first = await open(kv);
    // A result of the same ID and size saved after the switch is never touched.
    first.getState().addResult(fakeResult({ clientResultId: 'after', lessonId: 'sb-1-02' }));
    await flush();
    const reopened = await open(kv);
    expect(reopened.getState().results.map((r) => r.lessonId)).toEqual(['sb-1-01.old', 'sb-1-02']);
  });

  it('D43: a damaged result is dropped and the others are kept', async () => {
    const saved = {
      state: {
        results: [
          fakeResult(),
          { clientResultId: 'broken' },
          fakeResult({ clientResultId: 'id-3' }),
        ],
      },
      version: PROGRESS_VERSION,
    };
    const store = await open(memoryKeyValue({ progress: JSON.stringify(saved) }));
    expect(store.getState().results.map((r) => r.clientResultId)).toEqual([
      fakeResult().clientResultId,
      'id-3',
    ]);
  });

  it('D13: a result saved twice in a snapshot counts once', async () => {
    const saved = { state: { results: [fakeResult(), fakeResult()] }, version: PROGRESS_VERSION };
    const store = await open(memoryKeyValue({ progress: JSON.stringify(saved) }));
    expect(store.getState().results).toHaveLength(1);
  });

  it('D43: a load that fails still finishes, with defaults', async () => {
    const kv = memoryKeyValue({
      progress: JSON.stringify({ state: { results: [fakeResult()] }, version: PROGRESS_VERSION }),
    });
    const store = createProgressStore(kv);
    const stop = store.subscribe(() => {
      throw new Error('listener broke');
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    stop();
    expect(hasFailed('progress')).toBe(true);
  });

  it('D43: unreadable progress starts empty instead of crashing', async () => {
    for (const text of ['{"state":', '{"state":{"results":5},"version":1}', '7']) {
      const store = await open(memoryKeyValue({ progress: text }));
      expect(store.getState().results).toEqual([]);
    }
  });
  it('D18: after sign-up, results made without an account become pending', async () => {
    const store = await open();
    store.getState().addResult(fakeResult());
    store.getState().addResult(fakeResult({ clientResultId: 'id-2', sync: 'accepted' }));
    store.getState().markLocalPending('user-1');
    expect(store.getState().results.map((r) => r.sync)).toEqual(['pending', 'accepted']);
    expect(
      store
        .getState()
        .pendingResults()
        .map((r) => r.clientResultId),
    ).toEqual([fakeResult().clientResultId]);
  });

  it('R29, D13: verdicts from the server are saved on their results', async () => {
    const store = await open();
    store.getState().addResult(fakeResult({ sync: 'pending' }));
    store.getState().addResult(fakeResult({ clientResultId: 'id-2', sync: 'pending' }));
    store.getState().applyVerdicts([
      { clientResultId: fakeResult().clientResultId, status: 'progress_only', flags: ['too_fast'] },
      { clientResultId: 'unknown', status: 'accepted', flags: [] },
    ]);
    const [first, second] = store.getState().results;
    expect([first?.sync, first?.flags]).toEqual(['progress_only', ['too_fast']]);
    expect([second?.sync, second?.flags]).toEqual(['pending', undefined]);
  });

  it('D11, D61: a rejected result is removed, with a short note that survives a restart', async () => {
    const kv = memoryKeyValue();
    const store = await open(kv);
    store.getState().addResult(fakeResult({ sync: 'pending' }));
    store.getState().addResult(fakeResult({ clientResultId: 'id-2', sync: 'pending' }));
    store.getState().applyVerdicts([
      { clientResultId: 'id-2', status: 'rejected', flags: ['locked'] },
      { clientResultId: fakeResult().clientResultId, status: 'accepted', flags: [] },
    ]);
    expect(store.getState().results.map((r) => r.clientResultId)).toEqual([
      fakeResult().clientResultId,
    ]);
    await flush();
    expect((await open(kv)).getState().rejected).toEqual([
      { lessonId: 'sb-1-01', localDate: '2027-01-11', flags: ['locked'] },
    ]);
  });

  it('D61: at most 20 notes are kept, the newest', async () => {
    const store = await open();
    for (let i = 0; i < 25; i++) {
      store.getState().addResult(fakeResult({ clientResultId: `id-${i}`, lessonId: `l-${i}` }));
      store
        .getState()
        .applyVerdicts([{ clientResultId: `id-${i}`, status: 'rejected', flags: [] }]);
    }
    const notes = store.getState().rejected;
    expect([notes.length, notes[0]?.lessonId, notes.at(-1)?.lessonId]).toEqual([20, 'l-5', 'l-24']);
  });

  it('D60: prune drops synced results older than 60 days and keeps unsent ones', async () => {
    const store = await open();
    const old = { finishedAt: '2026-10-01T08:00:00.000Z' };
    store.getState().addResult(fakeResult({ clientResultId: 'a', sync: 'accepted', ...old }));
    store.getState().addResult(fakeResult({ clientResultId: 'b', sync: 'pending', ...old }));
    store.getState().addResult(fakeResult({ clientResultId: 'c', sync: 'accepted' }));
    store.getState().prune(new Date('2027-01-20T00:00:00.000Z'));
    expect(store.getState().results.map((r) => r.clientResultId)).toEqual(['b', 'c']);
  });

  it('D43: progress saved before notes existed loads with none', async () => {
    const kv = memoryKeyValue({
      progress: JSON.stringify({ state: { results: [fakeResult()] }, version: 1 }),
    });
    const store = await open(kv);
    expect([store.getState().results.length, store.getState().rejected]).toEqual([1, []]);
  });
});
