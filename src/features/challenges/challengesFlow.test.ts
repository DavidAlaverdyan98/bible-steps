import { fakeChallengesApi, summary } from '@/api/testingChallenges';
import type { SessionResult } from '@/domain/types.ts';
import { localDate } from '@/domain/time.ts';
import { ok } from '@/lib/result';

import {
  challengesError,
  createChallenge,
  createChallengesStore,
  joinChallenge,
  leaveChallenge,
  loadChallenges,
  previewPoints,
  withPreview,
} from './challengesFlow';

const refresh = () => Promise.resolve(ok(true as const));

function pending(over: Partial<SessionResult> = {}): SessionResult {
  return {
    clientResultId: 'r1',
    kind: 'lesson',
    courseId: 'simple',
    lessonId: 'sb-1-01',
    lang: 'en',
    startedAt: '2027-01-20T11:50:00.000Z',
    finishedAt: '2027-01-20T11:55:00.000Z',
    timeZone: 'Asia/Yerevan',
    localDate: localDate('2027-01-20'),
    estMinutes: 4,
    exerciseCount: 6,
    mistakes: 0,
    wrongExerciseIds: [],
    isRepeat: false,
    sync: 'pending',
    ...over,
  };
}

describe('challengesError', () => {
  it('D78: server codes become calm messages; a block is never named', () => {
    const server = (code: string) => challengesError({ kind: 'server', status: 400, code });
    expect(server('not_available')).toBe('not_available');
    expect(server('too_many_challenges')).toBe('too_many');
    expect(server('challenge_full')).toBe('full');
    expect(server('challenge_ended')).toBe('ended');
    expect(server('rate_limited')).toBe('rate_limited');
    expect(server('something_else')).toBe('failed');
    expect(challengesError({ kind: 'offline' })).toBe('offline');
    expect(challengesError({ kind: 'unauthorized' })).toBe('signed_out');
  });
});

describe('the challenges list in memory', () => {
  it('D78: an old action cannot restore a cleared account or offer push', async () => {
    const store = createChallengesStore();
    const onJoined = jest.fn();
    const pending = createChallenge(
      { api: fakeChallengesApi().api, refresh, onJoined },
      20,
      ['f'],
      store,
    );
    store.getState().clear();
    await pending;
    expect(store.getState().challenges).toEqual([]);
    expect(onJoined).not.toHaveBeenCalled();
  });

  it('D78: clear invalidates failures and unauthorized retries', async () => {
    const store = createChallengesStore();
    const fake = fakeChallengesApi();
    fake.failures.push({ kind: 'unauthorized' });
    const retry = jest.fn(refresh);
    const pending = loadChallenges({ api: fake.api, refresh: retry }, store);
    store.getState().clear();
    await pending;
    expect(retry).not.toHaveBeenCalled();
    expect(store.getState().status).toBe('idle');
  });
  it('D78: loads, keeps a created or joined challenge, and drops one left', async () => {
    const fake = fakeChallengesApi([summary({ id: 'a', myStatus: 'invited', myJoinedAt: null })]);
    const deps = { api: fake.api, refresh };
    const store = createChallengesStore();
    await loadChallenges(deps, store);
    expect(store.getState().challenges.map((c) => c.id)).toEqual(['a']);

    const joined = await joinChallenge(deps, 'a', store);
    expect(joined.ok).toBe(true);
    expect(store.getState().challenges[0]?.myStatus).toBe('joined');

    const made = await createChallenge(deps, 20, ['f1'], store);
    expect(made.ok && made.value.target).toBe(20);
    expect(fake.calls.at(-1)).toEqual({ method: 'create', args: [20, ['f1']] });
    expect(store.getState().challenges).toHaveLength(2);

    await leaveChallenge(deps, 'a', store);
    expect(store.getState().challenges.map((c) => c.id)).not.toContain('a');
  });

  it('R40, D79: creating or joining offers notifications; a refused one does not', async () => {
    const fake = fakeChallengesApi([summary({ id: 'a', myStatus: 'invited', myJoinedAt: null })]);
    const onJoined = jest.fn();
    const deps = { api: fake.api, refresh, onJoined };
    const store = createChallengesStore();
    await joinChallenge(deps, 'a', store);
    await createChallenge(deps, 20, ['f1'], store);
    expect(onJoined).toHaveBeenCalledTimes(2);
    fake.failures.push({ kind: 'offline' });
    await joinChallenge(deps, 'a', store);
    expect(onJoined).toHaveBeenCalledTimes(2);
  });

  it('R29: a failed load keeps what was shown and says why', async () => {
    const fake = fakeChallengesApi([summary()]);
    const deps = { api: fake.api, refresh };
    const store = createChallengesStore();
    await loadChallenges(deps, store);
    fake.failures.push({ kind: 'offline' });
    await loadChallenges(deps, store);
    expect(store.getState().status).toBe('error');
    expect(store.getState().error).toBe('offline');
    expect(store.getState().challenges).toHaveLength(1);
  });

  it('D78: a stale list or sync reply started before a leave never brings the challenge back', async () => {
    const a = summary({ id: 'a' });
    const b = summary({ id: 'b' });
    const store = createChallengesStore();
    store.getState().loaded([a, b]);

    // Simulate a sync starting before leave, then resolving afterwards with the old list.
    const startedRev = store.getState().revision;
    const fake = fakeChallengesApi([a, b]);
    await leaveChallenge({ api: fake.api, refresh }, 'a', store);
    expect(store.getState().challenges.map((c) => c.id)).toEqual(['b']);

    store.getState().loaded([a, b], startedRev);
    expect(store.getState().challenges.map((c) => c.id)).toEqual(['b']);

    // A fresh sync started after the leave applies normally.
    const nextRev = store.getState().revision;
    store.getState().loaded([b], nextRev);
    expect(store.getState().challenges.map((c) => c.id)).toEqual(['b']);
  });
});

describe('the preview (R29)', () => {
  const c = summary({ myJoinedAt: '2027-01-18T12:00:00.000Z' });

  it('R39, D78: unsent first completions and Practice of 6+ items add to my number', () => {
    expect(previewPoints(c, [pending()])).toBe(1);
    expect(
      previewPoints(c, [pending({ kind: 'practice', lessonId: null, exerciseCount: 6 })]),
    ).toBe(1);
    expect(
      previewPoints(c, [pending({ kind: 'practice', lessonId: null, exerciseCount: 5 })]),
    ).toBe(0);
    expect(previewPoints(c, [pending({ isRepeat: true })])).toBe(0);
  });

  it('D21: nothing finished before I joined, and nothing while only invited', () => {
    expect(previewPoints(c, [pending({ finishedAt: '2027-01-17T09:00:00.000Z' })])).toBe(0);
    const invited = summary({ myStatus: 'invited', myJoinedAt: null });
    expect(previewPoints(invited, [pending()])).toBe(0);
  });

  it('R29: the preview goes to my row and to the total, never to anyone else', () => {
    const shown = withPreview(c, [pending(), pending({ clientResultId: 'r2', lessonId: 'x' })]);
    expect(shown.total).toBe(20);
    expect(shown.members.map((m) => m.points)).toEqual([7, 8, 5]);
    expect(withPreview(c, [])).toBe(c);
  });
});
