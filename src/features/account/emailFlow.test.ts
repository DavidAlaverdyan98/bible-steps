import type { Backend, Profile, ProfileUpdate, SyncRequest } from '@/api/backend';
import type { EmailAuthApi } from '@/api/emailAuth';
import type { FacebookApi } from '@/api/facebookSignIn';
import { memoryKeyValue } from '@/data/keyValue';
import { createSyncEngine } from '@/data/sync';
import { TERMS_VERSION } from '@/domain/config.ts';
import { localDate } from '@/domain/time.ts';
import { err, ok } from '@/lib/result';
import { createAccountStore } from '@/state/account';
import { createLampChoiceStore } from '@/state/lampChoice';
import { createProgressStore } from '@/state/progress';
import { createServerStore } from '@/state/server';
import { createSettingsStore } from '@/state/settings';
import { fakeResult, fakeServerState, hydrated } from '@/state/testing';

import { pushProfile, type AccountDeps } from './accountFlow';
import {
  changePassword,
  emailConfirm,
  emailResend,
  emailResetPassword,
  emailSendReset,
  emailSignIn,
  emailSignUp,
  facebookSignIn,
} from './emailFlow';

const AT = '2027-01-11T09:00:00.000Z';
const fresh: Profile = {
  dailyGoal: 10,
  uiLanguage: null,
  username: null,
  avatarId: null,
  challengePushMuted: false,
  showSupporterBadge: false,
  usernameReset: false,
  consentLearningDataAt: null,
  termsVersion: null,
  termsAcceptedAt: null,
  ageConfirmedAt: null,
};
const consented: Profile = {
  ...fresh,
  uiLanguage: 'ru',
  consentLearningDataAt: AT,
  termsVersion: TERMS_VERSION,
  termsAcceptedAt: AT,
  ageConfirmedAt: AT,
};

const user = { userId: 'user-1', email: 'ani@example.com' };

function fakeEmailApi(overrides: Partial<EmailAuthApi> = {}) {
  const calls: string[] = [];
  const api: EmailAuthApi = {
    signUp: (email, _p, lang) => (calls.push(`signUp ${email} ${lang}`), Promise.resolve(ok(true))),
    verifyCode: (email, code, purpose) => (
      calls.push(`verify ${email} ${code} ${purpose}`),
      Promise.resolve(ok(user))
    ),
    signIn: (email) => (calls.push(`signIn ${email}`), Promise.resolve(ok(user))),
    resendSignUp: (email) => (calls.push(`resend ${email}`), Promise.resolve(ok(true))),
    sendResetCode: (email) => (calls.push(`reset ${email}`), Promise.resolve(ok(true))),
    setPassword: () => (calls.push('setPassword'), Promise.resolve(ok(true))),
    changePassword: () => (calls.push('changePassword'), Promise.resolve(ok(true))),
    usesPassword: () => Promise.resolve(true),
    setLanguage: (lang) => (calls.push(`lang ${lang}`), Promise.resolve()),
    ...overrides,
  };
  return { api, calls };
}

async function setup(profile: Profile) {
  const stores = {
    account: createAccountStore(memoryKeyValue()),
    progress: createProgressStore(memoryKeyValue()),
    settings: createSettingsStore(memoryKeyValue()),
    server: createServerStore(memoryKeyValue()),
    lamps: createLampChoiceStore(memoryKeyValue()),
  };
  await Promise.all(Object.values(stores).map(hydrated));
  stores.settings.getState().addCourse('simple-bible', AT);
  stores.settings.getState().completeOnboarding();
  stores.settings.getState().setUiLanguage('hy');
  let held = { ...profile };
  const calls = { updates: [] as ProfileUpdate[], syncs: [] as SyncRequest[], signedOut: 0 };
  const backend: Backend = {
    refreshSession: () => Promise.resolve(ok(true as const)),
    currentUser: () => Promise.resolve(ok(user)),
    signIn: () => Promise.resolve(ok(user)),
    signOut: () => {
      calls.signedOut++;
      return Promise.resolve();
    },
    readProfile: () => Promise.resolve(ok(held)),
    updateProfile: (u) => {
      calls.updates.push(u);
      held = {
        ...held,
        ...(u.uiLanguage !== undefined && { uiLanguage: u.uiLanguage }),
        ...(u.acceptConsent && consented),
      };
      return Promise.resolve(ok(held));
    },
    deleteAccount: () => Promise.resolve(ok(true as const)),
    enroll: () => Promise.resolve(ok([])),
    sync: (request) => {
      calls.syncs.push(request);
      return Promise.resolve(
        ok({
          verdicts: request.results.map((r) => ({
            clientResultId: r.clientResultId,
            status: 'accepted' as const,
            flags: [],
            localDate: r.localDate,
            minutes: r.estMinutes,
          })),
          state: fakeServerState({ dailyGoal: held.dailyGoal }),
        }),
      );
    },
  };
  const languages: string[] = [];
  const deps: AccountDeps = {
    backend,
    idToken: (provider) => Promise.resolve(ok({ provider, token: 't' })),
    signOutNative: () => Promise.resolve(),
    setAuthLanguage: (lang) => (languages.push(lang), Promise.resolve()),
    stores,
    now: () => new Date('2027-01-11T10:00:00.000Z'),
    today: () => localDate('2027-01-11'),
    sync: createSyncEngine({
      backend,
      stores,
      now: () => new Date(AT),
      timeZone: () => 'Asia/Yerevan',
      appVersion: '1.0.0',
      random: () => 0.5,
      timers: { set: () => 0, clear: () => {} },
    }),
  };
  return { deps, stores, calls, languages };
}

describe('email sign-up', () => {
  it('D105: checks the address and the password before asking the server', async () => {
    const { api, calls } = fakeEmailApi();
    expect(await emailSignUp(api, 'ani', 'long-enough-1', 'en')).toEqual(
      err({ kind: 'invalid_email' }),
    );
    expect(await emailSignUp(api, 'ani@example.com', 'short', 'en')).toEqual(
      err({ kind: 'password_short' }),
    );
    expect(await emailSignUp(api, 'ani@example.com', 'ա'.repeat(37), 'hy')).toEqual(
      err({ kind: 'password_long' }),
    );
    expect(calls).toEqual([]);
  });

  it('D105: sends the code with the app language, the address trimmed and lower-cased', async () => {
    const { api, calls } = fakeEmailApi();
    expect(await emailSignUp(api, ' Ani@Example.com ', 'long-enough-1', 'hy')).toEqual(
      ok('code_sent'),
    );
    expect(calls).toEqual(['signUp ani@example.com hy']);
  });

  it('R25, R27, D18, D105: the code confirms and signs in; consent and saved lessons as with Google', async () => {
    const { deps, stores, calls } = await setup(fresh);
    stores.progress.getState().addResult(fakeResult());
    const { api: email, calls: emailCalls } = fakeEmailApi();
    expect(
      await emailConfirm(deps, email, 'ani@example.com', '123456', 'typed-pass-1', 'sign_up'),
    ).toEqual(ok('done'));
    // D105: confirming clears the old password; the typed one is saved right after the code.
    expect(emailCalls).toEqual(['verify ani@example.com 123456 signup', 'setPassword']);
    expect(calls.updates[0]).toMatchObject({ acceptConsent: true });
    expect(calls.syncs[0]?.results.map((r) => r.clientResultId)).toEqual([
      fakeResult().clientResultId,
    ]);
    expect(stores.account.getState().userId).toBe('user-1');
  });

  it('D58, D105: from "I already have an account", a new account still asks for consent', async () => {
    const { deps } = await setup(fresh);
    const { api } = fakeEmailApi();
    expect(
      await emailConfirm(deps, api, 'ani@example.com', '123456', 'typed-pass-1', 'sign_in'),
    ).toEqual(ok('consent'));
  });

  it('D105: if the typed password cannot be saved after the code, nobody stays signed in', async () => {
    const { deps, stores, calls } = await setup(fresh);
    const { api } = fakeEmailApi({
      setPassword: () => Promise.resolve(err({ kind: 'offline' as const })),
    });
    expect(
      await emailConfirm(deps, api, 'ani@example.com', '123456', 'typed-pass-1', 'sign_up'),
    ).toEqual(err({ kind: 'offline' }));
    expect(calls.signedOut).toBe(1);
    expect(stores.account.getState().userId).toBeNull();
  });

  it('D105: a wrong code signs nobody in', async () => {
    const { deps, stores } = await setup(fresh);
    const { api } = fakeEmailApi({
      verifyCode: () => Promise.resolve(err({ kind: 'bad_code' as const })),
    });
    expect(
      await emailConfirm(deps, api, 'ani@example.com', '000000', 'typed-pass-1', 'sign_up'),
    ).toEqual(err({ kind: 'bad_code' }));
    expect(stores.account.getState().userId).toBeNull();
  });
});

describe('email sign-in', () => {
  it('D105: an unknown address and a wrong password get the same answer', async () => {
    const { deps } = await setup(consented);
    const { api } = fakeEmailApi({
      signIn: () => Promise.resolve(err({ kind: 'bad_credentials' as const })),
    });
    expect(await emailSignIn(deps, api, 'nobody@example.com', 'whatever-1', 'sign_in')).toEqual(
      err({ kind: 'bad_credentials' }),
    );
    expect(await emailSignIn(deps, api, 'not-an-email', 'whatever-1', 'sign_in')).toEqual(
      err({ kind: 'bad_credentials' }),
    );
  });

  it('D105: the right password on an unconfirmed address sends a new code', async () => {
    const { deps } = await setup(consented);
    const { api, calls } = fakeEmailApi({
      signIn: () => Promise.resolve(err({ kind: 'not_confirmed' as const })),
    });
    expect(await emailSignIn(deps, api, 'ani@example.com', 'right-pass-1', 'sign_in')).toEqual(
      err({ kind: 'not_confirmed' }),
    );
    expect(calls).toContain('resend ani@example.com');
  });

  it('D58, D105: an existing account keeps its own language, and the emails follow it', async () => {
    const { deps, stores, languages } = await setup(consented);
    const { api } = fakeEmailApi();
    expect(await emailSignIn(deps, api, 'ani@example.com', 'right-pass-1', 'sign_in')).toEqual(
      ok('done'),
    );
    expect(stores.settings.getState().uiLanguage).toBe('ru');
    expect(languages).toEqual(['ru']);
  });
});

describe('forgot password', () => {
  it('D105: always the same answer; only a bad address is refused before asking', async () => {
    const { api, calls } = fakeEmailApi();
    expect(await emailSendReset(api, 'nobody@example.com')).toEqual(ok('code_sent'));
    expect(await emailSendReset(api, 'nobody')).toEqual(err({ kind: 'invalid_email' }));
    expect(calls).toEqual(['reset nobody@example.com']);
  });

  it('D105: the code and a new password sign in (a Google account gets a password this way)', async () => {
    const { deps, stores } = await setup(consented);
    const { api, calls } = fakeEmailApi();
    expect(
      await emailResetPassword(deps, api, 'ani@example.com', '123456', 'new-pass-123', 'sign_in'),
    ).toEqual(ok('done'));
    expect(calls).toEqual(['verify ani@example.com 123456 recovery', 'setPassword']);
    expect(stores.account.getState().userId).toBe('user-1');
  });

  it('D105: a too-long new password is refused before the code is used', async () => {
    const { deps } = await setup(consented);
    const { api, calls } = fakeEmailApi();
    expect(
      await emailResetPassword(deps, api, 'ani@example.com', '123456', 'ж'.repeat(40), 'sign_in'),
    ).toEqual(err({ kind: 'password_long' }));
    expect(calls).toEqual([]);
  });

  it('D105: if the new password is refused, the half-finished sign-in is undone', async () => {
    const { deps, stores, calls: server } = await setup(consented);
    const { api } = fakeEmailApi({
      setPassword: () => Promise.resolve(err({ kind: 'weak_password' as const })),
    });
    expect(
      await emailResetPassword(deps, api, 'ani@example.com', '123456', 'new-pass-123', 'sign_in'),
    ).toEqual(err({ kind: 'weak_password' }));
    expect(server.signedOut).toBe(1);
    expect(stores.account.getState().userId).toBeNull();
  });

  it('D105: resend asks again for the code the person is waiting for', async () => {
    const { api, calls } = fakeEmailApi();
    await emailResend(api, 'Ani@example.com', 'signup');
    await emailResend(api, 'Ani@example.com', 'recovery');
    expect(calls).toEqual(['resend ani@example.com', 'reset ani@example.com']);
  });
});

describe('change password', () => {
  it('D105: checks the new password first, then asks the server', async () => {
    const { api, calls } = fakeEmailApi();
    expect(await changePassword(api, 'old-pass-123', 'short')).toEqual(
      err({ kind: 'password_short' }),
    );
    expect(await changePassword(api, 'old-pass-123', 'новый-пароль-1')).toEqual(ok(true));
    expect(calls).toEqual(['changePassword']);
  });
});

describe('Facebook', () => {
  it('R25, D105: signs in like Apple and Google, with consent', async () => {
    const { deps, calls } = await setup(fresh);
    const facebook: FacebookApi = { signIn: () => Promise.resolve(ok(user)) };
    expect(await facebookSignIn(deps, facebook, 'sign_up')).toEqual(ok('done'));
    expect(calls.updates[0]).toMatchObject({ acceptConsent: true });
  });

  it('D105: no email or a cancel signs nobody in', async () => {
    const { deps, stores } = await setup(fresh);
    for (const kind of ['no_email', 'cancelled'] as const) {
      const facebook: FacebookApi = { signIn: () => Promise.resolve(err({ kind })) };
      expect(await facebookSignIn(deps, facebook, 'sign_up')).toEqual(err({ kind }));
    }
    expect(stores.account.getState().userId).toBeNull();
  });
});

describe('email language', () => {
  it('D105: changing the app language changes the language of the code emails', async () => {
    const { deps, stores, languages } = await setup(consented);
    const { api } = fakeEmailApi();
    await emailSignIn(deps, api, 'ani@example.com', 'right-pass-1', 'sign_in');
    stores.account.getState().queueProfile({ uiLanguage: 'en' });
    await pushProfile(deps);
    expect(languages).toEqual(['ru', 'en']);
  });
});
