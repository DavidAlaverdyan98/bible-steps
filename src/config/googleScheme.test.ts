import { googleIosUrlScheme } from './googleScheme';

describe('googleIosUrlScheme', () => {
  it('reverses an iOS client ID into its URL scheme', () => {
    expect(googleIosUrlScheme('123-abc.apps.googleusercontent.com')).toBe(
      'com.googleusercontent.apps.123-abc',
    );
  });

  it('gives null for a missing or malformed ID', () => {
    expect(googleIosUrlScheme(undefined)).toBeNull();
    expect(googleIosUrlScheme('')).toBeNull();
    expect(googleIosUrlScheme('not-an-id')).toBeNull();
    expect(googleIosUrlScheme('x.apps.googleusercontent.com.evil')).toBeNull();
  });
});
