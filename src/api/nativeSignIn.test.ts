import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';

import { inExpoGo } from '@/lib/expoGo';

import { googleAvailable, nativeIdToken, nativeSignOut } from './nativeSignIn';

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: {
    ...jest.requireActual<typeof import('@/config/env')>('@/config/env').env,
    googleWebClientId: 'web-client.apps.googleusercontent.com',
    googleIosClientId: 'ios-client.apps.googleusercontent.com',
  },
}));

// The Google package as the app sees it in a development or store build: its sheet answers.
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(() => Promise.resolve(true)),
    signIn: jest.fn(),
    signOut: jest.fn(),
  },
  isCancelledResponse: (r: { type: string }) => r.type === 'cancelled',
  isErrorWithCode: () => false,
  isSuccessResponse: (r: { type: string }) => r.type === 'success',
  statusCodes: {},
}));

/** A fresh copy of the module, as after an app start: Google isn't loaded or set up yet. */
function freshModule(): typeof import('./nativeSignIn') {
  let fresh: typeof import('./nativeSignIn') | undefined;
  jest.isolateModules(() => {
    fresh = jest.requireActual<typeof import('./nativeSignIn')>('./nativeSignIn');
  });
  if (!fresh) throw new Error('not loaded');
  return fresh;
}

describe('native sign-out', () => {
  it('R28, D59: after an app restart (no sign-in in this run) it still forgets the Google account', async () => {
    jest.mocked(GoogleSignin.signOut).mockResolvedValue(null);
    await nativeSignOut();
    expect(GoogleSignin.configure).toHaveBeenCalledWith(
      expect.objectContaining({ webClientId: 'web-client.apps.googleusercontent.com' }),
    );
    expect(GoogleSignin.signOut).toHaveBeenCalledTimes(1);
  });
});

describe('native sign-out that fails', () => {
  it('D59: a Google setup that throws never stops a sign-out', async () => {
    jest.mocked(GoogleSignin.configure).mockClear();
    jest.mocked(GoogleSignin.signOut).mockClear();
    jest.mocked(GoogleSignin.configure).mockImplementationOnce(() => {
      throw new Error('bad client ID');
    });
    await expect(freshModule().nativeSignOut()).resolves.toBeUndefined();
    // The throwing setup was this test's own call, and Google's sign-out was skipped after it.
    expect(GoogleSignin.configure).toHaveBeenCalledTimes(1);
    expect(GoogleSignin.signOut).not.toHaveBeenCalled();
  });
});

describe('Google sign-in with its native module (D94)', () => {
  it('D94: Google is available', async () => {
    expect(await googleAvailable()).toBe(true);
  });

  it('D94: the Google sheet gives the ID token', async () => {
    jest
      .mocked(GoogleSignin.signIn)
      .mockResolvedValue({ type: 'success', data: { idToken: 'google-id-token' } } as Awaited<
        ReturnType<typeof GoogleSignin.signIn>
      >);
    expect(await nativeIdToken('google')).toEqual({
      ok: true,
      value: { provider: 'google', token: 'google-id-token' },
    });
  });
});

describe('in Expo Go (D94)', () => {
  beforeEach(() => jest.mocked(inExpoGo).mockReturnValue(true));
  afterEach(() => jest.mocked(inExpoGo).mockReturnValue(false));

  it('D94: Google is hidden and never set up; sign-out still finishes', async () => {
    jest.mocked(GoogleSignin.configure).mockClear();
    const fresh = freshModule();
    expect(await fresh.googleAvailable()).toBe(false);
    expect(await fresh.nativeIdToken('google')).toEqual({
      ok: false,
      error: { kind: 'unavailable' },
    });
    await expect(fresh.nativeSignOut()).resolves.toBeUndefined();
    expect(GoogleSignin.configure).not.toHaveBeenCalled();
  });

  it('D94: Apple is hidden on iPhone, where its token would be for Expo Go', async () => {
    const os = Platform.OS;
    Platform.OS = 'ios';
    try {
      expect(await freshModule().appleAvailable()).toBe(false);
    } finally {
      Platform.OS = os;
    }
  });
});
