import { FACEBOOK_SIGN_IN_ENABLED, facebookSignInShown } from './signInFlags';

it('D105: Facebook sign-in is off by default', () => {
  expect(FACEBOOK_SIGN_IN_ENABLED).toBe(false);
  expect(facebookSignInShown()).toBe(false);
});

it('D105: the setting alone turns the button on', () => {
  expect(facebookSignInShown(true)).toBe(true);
});
