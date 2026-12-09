import { GoogleSignin } from '@react-native-google-signin/google-signin';

import { nativeSignOut } from './nativeSignIn';

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: {
    ...jest.requireActual<typeof import('@/config/env')>('@/config/env').env,
    googleWebClientId: 'web-client.apps.googleusercontent.com',
    googleIosClientId: 'ios-client.apps.googleusercontent.com',
  },
}));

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
    // A fresh copy of the module, as after an app start: Google isn't set up yet.
    let fresh: typeof nativeSignOut = () => Promise.reject(new Error('not loaded'));
    jest.isolateModules(() => {
      fresh = jest.requireActual<typeof import('./nativeSignIn')>('./nativeSignIn').nativeSignOut;
    });
    await expect(fresh()).resolves.toBeUndefined();
    // The throwing setup was this test's own call, and Google's sign-out was skipped after it.
    expect(GoogleSignin.configure).toHaveBeenCalledTimes(1);
    expect(GoogleSignin.signOut).not.toHaveBeenCalled();
  });
});
