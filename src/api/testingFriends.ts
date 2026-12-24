import { err, ok } from '@/lib/result';

import type { ApiError } from './backend';
import type { BlockedUser, Friend, FriendRequest, FriendsApi, FoundUser } from './friendsApi';

/* A fake friends API for tests: lists to seed, calls recorded, and errors to answer with. */

export function fakeFriendsApi(
  seed: {
    friends?: Friend[];
    requests?: FriendRequest[];
    blocked?: BlockedUser[];
    users?: FoundUser[];
    inviter?: { username: string; avatarId: null } | null;
  } = {},
) {
  const data = {
    friends: [...(seed.friends ?? [])],
    requests: [...(seed.requests ?? [])],
    blocked: [...(seed.blocked ?? [])],
    users: [...(seed.users ?? [])],
    inviter: seed.inviter === undefined ? { username: 'anna.m', avatarId: null } : seed.inviter,
  };
  const calls: { method: string; args: unknown[] }[] = [];
  /** Errors to answer the next calls with, one per call, before answering normally. */
  const failures: ApiError[] = [];
  let invites = 0;

  const fail = () => {
    const next = failures.shift();
    return next ? err(next) : null;
  };
  const record = (method: string, ...args: unknown[]) => calls.push({ method, args });

  const api: FriendsApi = {
    friends() {
      record('friends');
      return Promise.resolve(fail() ?? ok([...data.friends]));
    },
    requests() {
      record('requests');
      return Promise.resolve(fail() ?? ok([...data.requests]));
    },
    blocked() {
      record('blocked');
      return Promise.resolve(fail() ?? ok([...data.blocked]));
    },
    createInvite() {
      record('createInvite');
      invites += 1;
      return Promise.resolve(
        fail() ??
          ok({
            id: `invite-${invites}`,
            code: `code${invites}AbCdEfGhIjKlMnOp`,
            expiresAt: '2027-01-18T09:00:00.000Z',
          }),
      );
    },
    revokeInvite(id) {
      record('revokeInvite', id);
      return Promise.resolve(fail() ?? ok(true as const));
    },
    previewInvite(code) {
      record('previewInvite', code);
      return Promise.resolve(
        fail() ??
          (data.inviter
            ? ok(data.inviter)
            : err({ kind: 'server', status: 404, code: 'invite_invalid' })),
      );
    },
    openInvite(code) {
      record('openInvite', code);
      return Promise.resolve(fail() ?? ok('pending' as const));
    },
    search(username) {
      record('search', username);
      const found = data.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
      return Promise.resolve(
        fail() ?? (found ? ok(found) : err({ kind: 'server', status: 404, code: 'not_found' })),
      );
    },
    sendRequest(userId) {
      record('sendRequest', userId);
      return Promise.resolve(fail() ?? ok('pending' as const));
    },
    act(action, userId) {
      record(action, userId);
      const failed = fail();
      if (failed) return Promise.resolve(failed);
      if (action === 'remove_friend' || action === 'block') {
        data.friends = data.friends.filter((f) => f.userId !== userId);
      }
      if (action === 'unblock') data.blocked = data.blocked.filter((b) => b.userId !== userId);
      if (action !== 'remove_friend' && action !== 'block' && action !== 'unblock') {
        data.requests = data.requests.filter((r) => r.userId !== userId);
        if (action === 'accept_request') {
          const r = seed.requests?.find((q) => q.userId === userId);
          if (r) data.friends.push({ ...r, streak: 0, courseIds: [], supporter: false });
        }
      }
      return Promise.resolve(ok(true as const));
    },
    report(userId, reason, note) {
      record('report', userId, reason, note);
      return Promise.resolve(fail() ?? ok(true as const));
    },
  };
  return { api, data, calls, failures };
}
