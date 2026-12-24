import type { ApiError, Profile, ProfileUpdate } from '@/api/backend';
import { memoryKeyValue } from '@/data/keyValue';
import { TERMS_VERSION } from '@/domain/config.ts';
import { err, ok, type Result } from '@/lib/result';
import { createAccountStore } from '@/state/account';
import { hydrated } from '@/state/testing';

import {
  forgetPushToken,
  offerChallengePush,
  refreshPushToken,
  setChallengePush,
  type PushDeps,
  type PushPort,
} from './pushFlow';

const AT = '2027-01-11T09:00:00.000Z';
const profile: Profile = {
  dailyGoal: 10,
  uiLanguage: 'en',
  username: 'anna',
  avatarId: 'sunrise',
  challengePushMuted: false,
  showSupporterBadge: false,
  usernameReset: false,
  consentLearningDataAt: AT,
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: AT,
  ageConfirmedAt: AT,
};
const TOKEN = 'ExponentPushToken[abc]';

async function setup(
  opts: {
    permission?: 'granted' | 'denied' | 'undetermined';
    allow?: boolean;
    token?: string | null;
    reply?: Result<Profile, ApiError>;
    signedIn?: boolean;
  } = {},
) {
  const account = createAccountStore(memoryKeyValue());
  await hydrated(account);
  if (opts.signedIn !== false) account.getState().signedIn('user-1', null, 'none');
  let permission = opts.permission ?? 'undetermined';
  const asked: number[] = [];
  const port: PushPort = {
    permission: () => Promise.resolve(permission),
    ask: () => {
      asked.push(1);
      if (permission === 'undetermined') permission = opts.allow === false ? 'denied' : 'granted';
      return Promise.resolve(permission === 'granted');
    },
    token: () =>
      Promise.resolve(
        opts.token === null ? null : { token: opts.token ?? TOKEN, platform: 'android' as const },
      ),
  };
  const updates: ProfileUpdate[] = [];
  const clock = { now: new Date(AT) };
  const deps: PushDeps = {
    account,
    port,
    now: () => clock.now,
    backend: {
      updateProfile: (u) => {
        updates.push(u);
        return Promise.resolve(opts.reply ?? ok({ ...profile, ...u }));
      },
    },
  };
  return { deps, account, updates, asked, clock };
}

describe('challenge push on the phone', () => {
  it('R40: the first challenge asks once, then saves the token', async () => {
    const { deps, account, updates, asked } = await setup();
    await offerChallengePush(deps);
    expect(asked).toHaveLength(1);
    expect(updates).toEqual([{ pushToken: { token: TOKEN, platform: 'android' } }]);
    expect(account.getState().pushToken).toBe(TOKEN);

    // A second challenge never asks again and sends nothing new.
    await offerChallengePush(deps);
    expect(asked).toHaveLength(1);
    expect(updates).toHaveLength(1);
  });

  it('R40: "Don\'t allow" saves nothing and is never asked about again', async () => {
    const { deps, account, updates, asked } = await setup({ allow: false });
    await offerChallengePush(deps);
    await offerChallengePush(deps);
    expect(asked).toHaveLength(1);
    expect(updates).toEqual([]);
    expect(account.getState().pushToken).toBeNull();
  });

  it('R40: nothing before a challenge, signed out, or without consent', async () => {
    const before = await setup({ permission: 'granted' });
    await refreshPushToken(before.deps);
    expect(before.updates).toEqual([]);

    const out = await setup({ signedIn: false });
    await offerChallengePush(out.deps);
    expect(out.asked).toEqual([]);
    expect(out.updates).toEqual([]);

    const consent = await setup();
    consent.account.getState().signedIn('user-1', null, 'first');
    await offerChallengePush(consent.deps);
    expect(consent.updates).toEqual([]);
  });

  it('R40: at app start a changed token is sent again; the same one is not', async () => {
    const { deps, account, updates } = await setup({ permission: 'granted' });
    await offerChallengePush(deps);
    await refreshPushToken(deps);
    expect(updates).toHaveLength(1);

    account.getState().pushTokenSaved('ExponentPushToken[old]');
    await refreshPushToken(deps);
    expect(updates).toHaveLength(2);
    expect(account.getState().pushToken).toBe(TOKEN);
  });

  it('D79: the saved token is sent again once a day, in case the server dropped it', async () => {
    const { deps, updates, clock } = await setup({ permission: 'granted' });
    await offerChallengePush(deps);
    clock.now = new Date(Date.parse(AT) + 23 * 3_600_000);
    await refreshPushToken(deps);
    expect(updates).toHaveLength(1);
    clock.now = new Date(Date.parse(AT) + 25 * 3_600_000);
    await refreshPushToken(deps);
    expect(updates).toHaveLength(2);
  });

  it('D79: a token an offline sign-out left behind is forgotten by the next account here', async () => {
    const { deps, account, updates } = await setup({ permission: 'granted' });
    // Account A signed out offline: the phone remembers A's token across the reset.
    account.getState().resetAll();
    account.getState().rememberPushToForget(TOKEN);
    await refreshPushToken(deps);
    expect(updates).toEqual([]); // nobody signed in yet

    account.getState().signedIn('user-2', null, 'none');
    await refreshPushToken(deps);
    // B never joined a challenge: the token is only forgotten, not saved for B.
    expect(updates).toEqual([{ forgetPushToken: TOKEN }]);
    expect(account.getState().pushToForget).toBeNull();
  });

  it('R40: offline, the token waits for the next start', async () => {
    const { deps, account } = await setup({ reply: err({ kind: 'offline' }) });
    await offerChallengePush(deps);
    expect(account.getState().pushAsked).toBe(true);
    expect(account.getState().pushToken).toBeNull();
  });

  it('R40: no token from the phone (e.g. no Firebase in this build) sends nothing', async () => {
    const { deps, updates } = await setup({ token: null });
    await offerChallengePush(deps);
    expect(updates).toEqual([]);
  });

  it('R40, D79: sign-out forgets the saved token on the server', async () => {
    const { deps, updates } = await setup();
    await offerChallengePush(deps);
    expect(await forgetPushToken(deps)).toBeNull();
    expect(updates.at(-1)).toEqual({ forgetPushToken: TOKEN });

    const none = await setup();
    await forgetPushToken(none.deps);
    expect(none.updates).toEqual([]);
  });

  it('R40: Me → challenge notifications off and on', async () => {
    const { deps, account, updates } = await setup({ permission: 'granted' });
    expect(await setChallengePush(deps, false)).toBe(true);
    expect(account.getState().challengePushMuted).toBe(true);
    expect(await setChallengePush(deps, true)).toBe(true);
    expect(account.getState().challengePushMuted).toBe(false);
    expect(updates.slice(0, 2)).toEqual([
      { challengePushMuted: true },
      { challengePushMuted: false },
    ]);
    // Turning them on is a choice to get them: this phone's token is saved too.
    expect(updates[2]).toEqual({ pushToken: { token: TOKEN, platform: 'android' } });
  });

  it('R40: a refused change keeps the old setting', async () => {
    const { deps, account } = await setup({ reply: err({ kind: 'offline' }) });
    expect(await setChallengePush(deps, false)).toBe(false);
    expect(account.getState().challengePushMuted).toBe(false);
  });
});
