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
