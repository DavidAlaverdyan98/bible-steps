import { fakeFriendsApi } from '@/api/testingFriends';
import { memoryKeyValue } from '@/data/keyValue';
import { err, ok } from '@/lib/result';

import {
  createFriendsStore,
  currentInvite,
  forgetInvite,
  friendsError,
  loadFriends,
  rememberInvite,
  renewInvite,
  takePendingInvite,
  withSession,
} from './friendsFlow';

const NOW = new Date('2027-01-11T09:00:00.000Z');
const refreshOk = () => Promise.resolve(ok(true as const));

function inviteDeps(kv = memoryKeyValue(), userId = 'me') {
  const fake = fakeFriendsApi();
  return { fake, deps: { api: fake.api, refresh: refreshOk, kv, userId, now: () => NOW } };
}

describe('friends flow', () => {
  it.each([false, true])(
    'D77: clearing during a load discards its reply (failure %s)',
    async (fail) => {
      const store = createFriendsStore();
      const { fake, deps } = inviteDeps();
      if (fail) fake.failures.push({ kind: 'offline' });
      const pending = loadFriends(deps, store);
      store.getState().clear();
      await pending;
      expect(store.getState().status).toBe('idle');
    },
  );
  it('D76: server codes become calm messages; nothing else leaks', () => {
    expect(friendsError({ kind: 'offline' })).toBe('offline');
    expect(friendsError({ kind: 'server', status: 404, code: 'not_found' })).toBe('not_found');
    expect(friendsError({ kind: 'server', status: 404, code: 'invite_invalid' })).toBe(
      'invite_invalid',
    );
    expect(friendsError({ kind: 'server', status: 409, code: 'cannot_friend_self' })).toBe(
      'own_invite',
    );
    expect(friendsError({ kind: 'server', status: 429, code: 'rate_limited' })).toBe(
      'rate_limited',
    );
    expect(friendsError({ kind: 'server', code: 'request_already_pending' })).toBe('already_asked');
    expect(friendsError({ kind: 'server', code: 'request_already_sent' })).toBe('already_asked');
    expect(friendsError({ kind: 'server', code: 'already_friends' })).toBe('already_friends');
    expect(friendsError({ kind: 'server', status: 500 })).toBe('failed');
    expect(friendsError({ kind: 'invalid_reply' })).toBe('failed');
  });

  it('D63: after a 401 the session is refreshed once and the call tried again', async () => {
    const run = jest
      .fn()
      .mockResolvedValueOnce(err({ kind: 'unauthorized' }))
      .mockResolvedValueOnce(ok('done'));
    const refresh = jest.fn(refreshOk);
    await expect(withSession(run, refresh)).resolves.toEqual(ok('done'));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledTimes(2);

    const gone = () => Promise.resolve(err({ kind: 'unauthorized' as const }));
    await expect(withSession(gone, gone)).resolves.toEqual(err('signed_out'));
  });

  it('R34, R35: loads requests and friends together, and keeps the list if a reload fails', async () => {
    const store = createFriendsStore();
    const fake = fakeFriendsApi({
      friends: [{ userId: 'f1', username: 'hayk_s', avatarId: null, streak: 12, courseIds: [], supporter: false }],
      requests: [{ userId: 'r1', username: 'anna.m', avatarId: null, direction: 'incoming' }],
    });
    await loadFriends({ api: fake.api, refresh: refreshOk }, store);
    expect(store.getState()).toMatchObject({ status: 'ready', error: null });
    expect(store.getState().friends.map((f) => f.username)).toEqual(['hayk_s']);
    expect(store.getState().requests.map((r) => r.username)).toEqual(['anna.m']);

    fake.failures.push({ kind: 'offline' });
    await loadFriends({ api: fake.api, refresh: refreshOk }, store);
    expect(store.getState()).toMatchObject({ status: 'error', error: 'offline' });
    expect(store.getState().friends).toHaveLength(1);

    store.getState().clear();
    expect(store.getState().friends).toEqual([]);
  });

  it('D20, D77: the same invite is shared again until it nears its end', async () => {
    const kv = memoryKeyValue();
    const { fake, deps } = inviteDeps(kv);
    const first = await currentInvite(deps);
    const again = await currentInvite(deps);
    expect(first.ok && again.ok && again.value.code === first.value.code).toBe(true);
    expect(fake.calls.filter((c) => c.method === 'createInvite')).toHaveLength(1);

    const late = { ...deps, now: () => new Date('2027-01-18T08:30:00.000Z') };
    const fresh = await currentInvite(late);
    expect(fresh.ok && first.ok && fresh.value.code !== first.value.code).toBe(true);
  });

  it('D77: another account on this phone never reuses the saved invite', async () => {
    const kv = memoryKeyValue();
    const mine = inviteDeps(kv, 'me');
    await currentInvite(mine.deps);
    const theirs = inviteDeps(kv, 'someone-else');
    await currentInvite(theirs.deps);
    expect(theirs.fake.calls.map((c) => c.method)).toEqual(['createInvite']);
  });

  it('D20: "New link" revokes the old invite and makes another', async () => {
    const { fake, deps } = inviteDeps();
    const first = await currentInvite(deps);
    const renewed = await renewInvite(deps);
    expect(fake.calls.map((c) => c.method)).toEqual([
      'createInvite',
      'revokeInvite',
      'createInvite',
    ]);
    expect(fake.calls[1]?.args).toEqual([first.ok ? first.value.id : '']);
    expect(renewed.ok && first.ok && renewed.value.code !== first.value.code).toBe(true);
  });

  it('D20: offline, "New link" keeps the old invite', async () => {
    const { fake, deps } = inviteDeps();
    await currentInvite(deps);
    fake.failures.push({ kind: 'offline' });
    await expect(renewInvite(deps)).resolves.toEqual(err('offline'));
    expect(fake.calls.filter((c) => c.method === 'createInvite')).toHaveLength(1);
  });

  it('D77: signing out forgets the saved invite', async () => {
    const kv = memoryKeyValue();
    const { deps } = inviteDeps(kv);
    await currentInvite(deps);
    await forgetInvite(kv);
    expect(kv.snapshot()).toEqual({});
  });

  it('D77: an invite opened before sign-up is handed over once', () => {
    rememberInvite('abc123');
    expect(takePendingInvite()).toBe('abc123');
    expect(takePendingInvite()).toBeNull();
  });
});
