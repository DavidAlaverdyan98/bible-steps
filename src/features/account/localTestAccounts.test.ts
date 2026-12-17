import * as empty from './localTestAccounts.empty';
import {
  LOCAL_TEST_ACCOUNTS,
  localTestCredentials,
  localTestSignInEnabled,
} from './localTestAccounts';

describe('D81: dev-only local test accounts', () => {
  const localSb = { url: 'http://192.168.1.10:54321', publishableKey: 'local-key' };
  const cloudSb = { url: 'https://example.supabase.co', publishableKey: 'cloud-key' };

  it('D81: enables local test sign-in ONLY when __DEV__, development channel, and http:// URL all hold', () => {
    expect(localTestSignInEnabled(true, 'development', localSb)).toBe(true);
    expect(localTestSignInEnabled(false, 'development', localSb)).toBe(false);
    expect(localTestSignInEnabled(true, 'preview', localSb)).toBe(false);
    expect(localTestSignInEnabled(true, 'production', localSb)).toBe(false);
    expect(localTestSignInEnabled(true, 'development', cloudSb)).toBe(false);
    expect(localTestSignInEnabled(true, 'development', undefined)).toBe(false);
  });

  it('D81: provides A, B, and C credentials on local.test', () => {
    expect(LOCAL_TEST_ACCOUNTS.map((a) => a.id)).toEqual(['a', 'b', 'c']);
    expect(localTestCredentials('a')?.email).toBe('test-a@local.test');
    expect(localTestCredentials('b')?.email).toBe('test-b@local.test');
    expect(localTestCredentials('c')?.email).toBe('test-c@local.test');
  });

  it('D81: the empty twin used in preview and production disables everything', () => {
    expect(empty.LOCAL_TEST_ACCOUNTS).toEqual([]);
    expect(empty.localTestSignInEnabled(true, 'development', localSb)).toBe(false);
    expect(empty.localTestCredentials('a')).toBeNull();
  });
});
