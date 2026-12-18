import { create } from 'zustand';

import type { ApiError } from '@/api/backend';
import type { ChallengeSummary, ChallengesApi } from '@/api/challengesApi';
import { pointsFor, type ChallengeResult } from '@/domain/challenge.ts';
import type { ChallengeTarget } from '@/domain/config.ts';
import type { SessionResult } from '@/domain/types.ts';
import { err, ok, type Result } from '@/lib/result';

/* The challenge screens' logic (R38, R39, D21, D78), kept out of the screens so it can be tested
   with a fake API. Summaries live in memory only: nothing about other people is saved on this
   phone (D77, D78). */

/** What a screen tells the user when a challenges call fails. Keys under `challenges.errors`. */
export type ChallengesError =
  | 'offline'
  | 'signed_out'
  | 'not_available'
  | 'too_many'
  | 'full'
  | 'ended'
  | 'rate_limited'
  | 'failed';

export function challengesError(error: ApiError): ChallengesError {
  if (error.kind === 'offline') return 'offline';
  if (error.kind === 'unauthorized') return 'signed_out';
  if (error.kind !== 'server') return 'failed';
  switch (error.code) {
    case 'not_available':
      return 'not_available';
    case 'too_many_challenges':
      return 'too_many';
    case 'challenge_full':
      return 'full';
    case 'challenge_ended':
      return 'ended';
    case 'rate_limited':
      return 'rate_limited';
    default:
      return 'failed';
  }
}

export type ChallengesDeps = {
  api: ChallengesApi;
  refresh: () => Promise<Result<true, ApiError>>;
  /** R40, D79: after a challenge was created or joined (offers notifications the first time). */
  onJoined?: () => void;
};

/** After a 401, gets a new access token once and tries again. */
async function withSession<T>(
  store: Store,
  deps: ChallengesDeps,
  run: () => Promise<Result<T, ApiError>>,
): Promise<Result<T, ChallengesError>> {
  const session = store.getState().session;
  let reply = await run();
  if (store.getState().session !== session) return err('signed_out');
  if (!reply.ok && reply.error.kind === 'unauthorized') {
    const fresh = await deps.refresh();
    if (store.getState().session !== session) return err('signed_out');
    if (!fresh.ok) return err(challengesError(fresh.error));
    reply = await run();
    if (store.getState().session !== session) return err('signed_out');
  }
  return reply.ok ? ok(reply.value) : err(challengesError(reply.error));
}

// ---------------------------------------------------------------------------------------------
// The summaries, in memory.

export type ChallengesData = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: ChallengesError | null;
  challenges: ChallengeSummary[];
  /** Incremented on every local change (put/remove/clear) so stale replies are ignored. */
  revision: number;
};

export type ChallengesStore = ChallengesData & {
  session: number;
  /** Applies a full list unless a local change happened after `ifRevision` was captured. */
  loaded: (challenges: ChallengeSummary[], ifRevision?: number) => void;
  loading: () => void;
  failed: (error: ChallengesError) => void;
  /** One challenge changed (created, joined, invited). */
  put: (challenge: ChallengeSummary) => void;
  remove: (id: string) => void;
  /** Signed out or another account: forget everything. */
  clear: () => void;
};

const EMPTY: ChallengesData = {
  status: 'idle',
  error: null,
  challenges: [],
  revision: 0,
};

export function createChallengesStore() {
  return create<ChallengesStore>()((set, get) => ({
    ...EMPTY,
    session: 0,
    loaded: (challenges, ifRevision) => {
      if (ifRevision !== undefined && get().revision !== ifRevision) return;
      set({ status: 'ready', error: null, challenges });
    },
    loading: () => set({ status: 'loading' }),
    failed: (error) => set({ status: 'error', error }),
    put: (challenge) => {
      const others = get().challenges.filter((c) => c.id !== challenge.id);
      set({ challenges: [...others, challenge], revision: get().revision + 1 });
    },
    remove: (id) =>
      set({
        challenges: get().challenges.filter((c) => c.id !== id),
        revision: get().revision + 1,
      }),
    clear: () => set({ ...EMPTY, session: get().session + 1, revision: get().revision + 1 }),
  }));
}

/** The app's one list of challenges (fed by the challenges function and by every sync). */
export const useChallenges = createChallengesStore();

type Store = Pick<ReturnType<typeof createChallengesStore>, 'getState'>;

export async function loadChallenges(deps: ChallengesDeps, store: Store = useChallenges) {
  const rev = store.getState().revision;
  store.getState().loading();
  const reply = await withSession(store, deps, () => deps.api.list());
  if (store.getState().revision !== rev) return;
  if (!reply.ok) return store.getState().failed(reply.error);
  store.getState().loaded(reply.value, rev);
}

/** Runs one action that answers with a summary, and keeps it in the list. */
async function changed(
  deps: ChallengesDeps,
  store: Store,
  run: () => Promise<Result<ChallengeSummary, ApiError>>,
): Promise<Result<ChallengeSummary, ChallengesError>> {
  const session = store.getState().session;
  const reply = await withSession(store, deps, run);
  if (store.getState().session !== session) return err('signed_out');
  if (reply.ok) store.getState().put(reply.value);
  return reply;
}

export const createChallenge = (
  deps: ChallengesDeps,
  target: ChallengeTarget,
  friendIds: string[],
  store: Store = useChallenges,
) =>
  joined(
    deps,
    changed(deps, store, () => deps.api.create(target, friendIds)),
  );

export const joinChallenge = (deps: ChallengesDeps, id: string, store: Store = useChallenges) =>
  joined(
    deps,
    changed(deps, store, () => deps.api.join(id)),
  );

async function joined<T>(
  deps: ChallengesDeps,
  reply: Promise<Result<T, ChallengesError>>,
): Promise<Result<T, ChallengesError>> {
  const done = await reply;
  if (done.ok) deps.onJoined?.();
  return done;
}

export const inviteToChallenge = (
  deps: ChallengesDeps,
  id: string,
  friendId: string,
  store: Store = useChallenges,
) => changed(deps, store, () => deps.api.invite(id, friendId));

/** Leave, or decline an invitation: it disappears from the list. */
export async function leaveChallenge(
  deps: ChallengesDeps,
  id: string,
  store: Store = useChallenges,
): Promise<Result<true, ChallengesError>> {
  const session = store.getState().session;
  const reply = await withSession(store, deps, () => deps.api.leave(id));
  if (store.getState().session !== session) return err('signed_out');
  if (reply.ok) store.getState().remove(id);
  return reply;
}

// ---------------------------------------------------------------------------------------------
// The preview (R29): the user's own unsent results that would count, added to their number until
// the next sync answers with the official one.

/** Points the server will probably add for these unsent results; the server decides (D78). */
export function previewPoints(challenge: ChallengeSummary, pending: readonly SessionResult[]) {
  if (challenge.myStatus !== 'joined' || challenge.myJoinedAt === null) return 0;
  const member = { status: 'joined' as const, joinedAt: challenge.myJoinedAt };
  const window = { startsAt: challenge.startsAt, endsAt: challenge.endsAt };
  return pending.reduce((sum, r) => {
    const result: ChallengeResult = {
      kind: r.kind,
      status: 'accepted',
      isRepeat: r.isRepeat,
      finishedAt: r.finishedAt,
      itemCount: r.exerciseCount,
    };
    return sum + pointsFor(result, window, member);
  }, 0);
}

/** The challenge as the screen shows it: the preview added to the user's own number and the total. */
export function withPreview(
  challenge: ChallengeSummary,
  pending: readonly SessionResult[],
): ChallengeSummary {
  const extra = previewPoints(challenge, pending);
  if (extra === 0) return challenge;
  return {
    ...challenge,
    total: challenge.total + extra,
    members: challenge.members.map((m) => (m.isMe ? { ...m, points: m.points + extra } : m)),
  };
}
