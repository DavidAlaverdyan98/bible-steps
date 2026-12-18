import { z } from 'zod';
import { create } from 'zustand';

import type { ApiError } from '@/api/backend';
import type { Friend, FriendRequest, FriendsApi, Invite } from '@/api/friendsApi';
import type { KeyValue } from '@/data/keyValue';
import { err, ok, type Result } from '@/lib/result';

/* The Friends screens' logic (R34–R36, D20, D76, D77), kept out of the screens so it can be tested
   with a fake API. Friends' details live in memory only: nothing about other people is saved on
   this phone (privacy). */

/** What a screen tells the user when a friends call fails. Keys under `friends.errors`. */
export type FriendsError =
  | 'offline'
  | 'not_found'
  | 'invite_invalid'
  | 'own_invite'
  | 'rate_limited'
  | 'already_friends'
  | 'already_asked'
  | 'signed_out'
  | 'failed';

export function friendsError(error: ApiError): FriendsError {
  if (error.kind === 'offline') return 'offline';
  if (error.kind === 'unauthorized') return 'signed_out';
  if (error.kind !== 'server') return 'failed';
  switch (error.code) {
    case 'not_found':
      return 'not_found';
    case 'invite_invalid':
      return 'invite_invalid';
    case 'cannot_friend_self':
      return 'own_invite';
    case 'rate_limited':
      return 'rate_limited';
    case 'already_friends':
      return 'already_friends';
    case 'request_already_sent':
    case 'request_already_pending':
      return 'already_asked';
    default:
      return 'failed';
  }
}

/** After a 401, gets a new access token once and tries again (as saveProfile does). */
export async function withSession<T>(
  run: () => Promise<Result<T, ApiError>>,
  refresh: () => Promise<Result<true, ApiError>>,
  store: Pick<ReturnType<typeof createFriendsStore>, 'getState'> = useFriends,
): Promise<Result<T, FriendsError>> {
  const session = store.getState().session;
  let reply = await run();
  if (store.getState().session !== session) return err('signed_out');
  if (!reply.ok && reply.error.kind === 'unauthorized') {
    const fresh = await refresh();
    if (store.getState().session !== session) return err('signed_out');
    if (!fresh.ok) return err(friendsError(fresh.error));
    reply = await run();
  }
  if (store.getState().session !== session) return err('signed_out');
  return reply.ok ? ok(reply.value) : err(friendsError(reply.error));
}

// ---------------------------------------------------------------------------------------------
// The list on S19: requests and friends, in memory.

export type FriendsData = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: FriendsError | null;
  friends: Friend[];
  requests: FriendRequest[];
};

export type FriendsStore = FriendsData & {
  session: number;
  loaded: (friends: Friend[], requests: FriendRequest[]) => void;
  loading: () => void;
  failed: (error: FriendsError) => void;
  /** Signed out or another account: forget everyone. */
  clear: () => void;
};

const EMPTY: FriendsData = { status: 'idle', error: null, friends: [], requests: [] };

export function createFriendsStore() {
  return create<FriendsStore>()((set) => ({
    ...EMPTY,
    session: 0,
    loaded: (friends, requests) => set({ status: 'ready', error: null, friends, requests }),
    loading: () => set({ status: 'loading' }),
    failed: (error) => set({ status: 'error', error }),
    clear: () => set((s) => ({ ...EMPTY, session: s.session + 1 })),
  }));
}

/** The app's one friends list. */
export const useFriends = createFriendsStore();

export type FriendsDeps = {
  api: FriendsApi;
  refresh: () => Promise<Result<true, ApiError>>;
};

/** Loads requests and friends together; keeps the last list on screen if it fails. */
export async function loadFriends(
  deps: FriendsDeps,
  store: Pick<ReturnType<typeof createFriendsStore>, 'getState'> = useFriends,
): Promise<void> {
  const session = store.getState().session;
  store.getState().loading();
  const [friends, requests] = await Promise.all([
    withSession(() => deps.api.friends(), deps.refresh, store),
    withSession(() => deps.api.requests(), deps.refresh, store),
  ]);
  if (session !== store.getState().session) return;
  if (!friends.ok) return store.getState().failed(friends.error);
  if (!requests.ok) return store.getState().failed(requests.error);
  store.getState().loaded(friends.value, requests.value);
}

// ---------------------------------------------------------------------------------------------
// The current invite (D20, D77): a code is shown only once by the server, so the phone keeps the
// last one it made and shares it again until it expires. "New link" revokes it and makes another.

const INVITE_KEY = 'friends.invite.v1';
/** Don't share a link that dies within the hour. */
const MIN_LIFE_MS = 3_600_000;

const SavedInviteSchema = z.object({
  userId: z.string(),
  id: z.string(),
  code: z.string(),
  expiresAt: z.string(),
});

async function readSaved(kv: KeyValue): Promise<z.infer<typeof SavedInviteSchema> | null> {
  try {
    const raw = await kv.getItem(INVITE_KEY);
    if (raw === null) return null;
    const parsed = SavedInviteSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export type InviteDeps = FriendsDeps & { kv: KeyValue; userId: string; now: () => Date };

/** The invite to share: the saved one while it still works for this account, else a new one. */
export async function currentInvite(deps: InviteDeps): Promise<Result<Invite, FriendsError>> {
  const session = useFriends.getState().session;
  const saved = await readSaved(deps.kv);
  if (session !== useFriends.getState().session) return err('signed_out');
  if (
    saved &&
    saved.userId === deps.userId &&
    Date.parse(saved.expiresAt) - deps.now().getTime() > MIN_LIFE_MS
  ) {
    return ok({ id: saved.id, code: saved.code, expiresAt: saved.expiresAt });
  }
  return makeInvite(deps);
}

/** "New link": revokes the saved invite (if any, best effort) and makes a fresh one. */
export async function renewInvite(deps: InviteDeps): Promise<Result<Invite, FriendsError>> {
  const session = useFriends.getState().session;
  const saved = await readSaved(deps.kv);
  if (session !== useFriends.getState().session) return err('signed_out');
  if (saved && saved.userId === deps.userId) {
    const revoked = await withSession(() => deps.api.revokeInvite(saved.id), deps.refresh);
    if (!revoked.ok && revoked.error !== 'failed') return revoked;
  }
  return makeInvite(deps);
}

async function makeInvite(deps: InviteDeps): Promise<Result<Invite, FriendsError>> {
  const made = await withSession(() => deps.api.createInvite(), deps.refresh);
  if (!made.ok) return made;
  await deps.kv
    .setItem(INVITE_KEY, JSON.stringify({ userId: deps.userId, ...made.value }))
    .catch(() => undefined);
  return made;
}

/** Signed out: the saved code is forgotten too. */
export async function forgetInvite(kv: KeyValue): Promise<void> {
  await kv.removeItem(INVITE_KEY).catch(() => undefined);
}

// ---------------------------------------------------------------------------------------------
// An invite opened before signing up (S22): remembered in memory until sign-up ends.

let pendingInvite: string | null = null;

export function rememberInvite(code: string): void {
  pendingInvite = code;
}

/** The invite waiting for sign-up, once: reading it forgets it. */
export function takePendingInvite(): string | null {
  const code = pendingInvite;
  pendingInvite = null;
  return code;
}
