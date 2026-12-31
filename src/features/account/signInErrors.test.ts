import { signInErrorKey } from './signInErrors';

it('D105: sign-in errors stay general: an unknown address and a wrong password read the same', () => {
  expect(signInErrorKey({ kind: 'bad_credentials' })).toBe('account.email.badCredentials');
  expect(signInErrorKey({ kind: 'server' })).toBe('account.failed');
  expect(signInErrorKey({ kind: 'unauthorized' })).toBe('account.failed');
  expect(signInErrorKey({ kind: 'server' }, 'account.consentFailed')).toBe('account.consentFailed');
});

it('D105: friendly messages for too many tries, a wrong code and a too-long password', () => {
  expect(signInErrorKey({ kind: 'too_many' })).toBe('account.email.tooMany');
  expect(signInErrorKey({ kind: 'bad_code' })).toBe('account.email.badCode');
  expect(signInErrorKey({ kind: 'password_long' })).toBe('account.email.passwordLong');
});

it('D105: Facebook without an email has its own message; a cancel shows nothing here', () => {
  expect(signInErrorKey({ kind: 'no_email' })).toBe('account.facebook.noEmail');
  expect(signInErrorKey({ kind: 'cancelled' })).toBeNull();
});
