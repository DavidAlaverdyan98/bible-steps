import { err, ok } from '@/lib/result';

import type { ApiError } from './backend';
import type { ChallengeSummary, ChallengesApi } from './challengesApi';

/* A fake challenges API for tests: summaries to seed, calls recorded, errors to answer with. */

export const NOW = '2027-01-20T12:00:00.000Z';

/** A summary for tests: joined, created by me, one friend, ending in 3 days. */
export function summary(over: Partial<ChallengeSummary> = {}): ChallengeSummary {
  return {
    id: 'ch-1',
    target: 30,
    startsAt: '2027-01-16T12:00:00.000Z',
    endsAt: '2027-01-23T12:00:00.000Z',
    status: 'active',
    myStatus: 'joined',
    myJoinedAt: '2027-01-16T12:00:00.000Z',
    createdByMe: true,
    creator: { username: 'me_user', avatarId: null },
    total: 18,
    seats: 3,
    leftUserIds: [],
    members: [
      { userId: 'u-me', username: 'me_user', avatarId: null, points: 5, status: 'joined', isMe: true, supporter: false },
      { userId: 'u-hayk', username: 'hayk_s', avatarId: 'hills', points: 8, status: 'joined', isMe: false, supporter: false },
      { userId: 'u-mariam', username: 'mariam.k', avatarId: null, points: 5, status: 'joined', isMe: false, supporter: false },
    ],
    ...over,
  };
}

export function fakeChallengesApi(seed: ChallengeSummary[] = []) {
  const data = { challenges: [...seed] };
  const calls: { method: string; args: unknown[] }[] = [];
  /** Errors to answer the next calls with, one per call, before answering normally. */
  const failures: ApiError[] = [];
  const fail = () => {
    const next = failures.shift();
    return next ? err(next) : null;
  };
  const find = (id: string) => data.challenges.find((c) => c.id === id);
  const gone = err<ApiError>({ kind: 'server', status: 404, code: 'not_available' });

  const api: ChallengesApi = {
    list() {
      calls.push({ method: 'list', args: [] });
      return Promise.resolve(fail() ?? ok([...data.challenges]));
    },
    create(target, friendIds) {
      calls.push({ method: 'create', args: [target, friendIds] });
      const made = summary({ id: `ch-new-${data.challenges.length}`, target, total: 0 });
      data.challenges.push(made);
      return Promise.resolve(fail() ?? ok(made));
    },
    invite(id, friendId) {
      calls.push({ method: 'invite', args: [id, friendId] });
      const c = find(id);
      return Promise.resolve(fail() ?? (c ? ok(c) : gone));
    },
    join(id) {
      calls.push({ method: 'join', args: [id] });
      const c = find(id);
      const joined = c ? { ...c, myStatus: 'joined' as const, myJoinedAt: NOW } : null;
      return Promise.resolve(fail() ?? (joined ? ok(joined) : gone));
    },
    leave(id) {
      calls.push({ method: 'leave', args: [id] });
      data.challenges = data.challenges.filter((c) => c.id !== id);
      return Promise.resolve(fail() ?? ok(true as const));
    },
  };
  return { api, data, calls, failures };
}
