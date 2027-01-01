import { blockedAndroidPermissions } from './androidPermissions';

describe('blockedAndroidPermissions (audit issue 11)', () => {
  it('R26: no build asks for external storage', () => {
    for (const profile of [undefined, 'development', 'preview', 'store-test', 'production']) {
      expect(blockedAndroidPermissions(profile)).toEqual(
        expect.arrayContaining([
          'android.permission.READ_EXTERNAL_STORAGE',
          'android.permission.WRITE_EXTERNAL_STORAGE',
        ]),
      );
    }
  });

  it('R26: only development builds keep drawing over other apps, for the developer tools', () => {
    expect(blockedAndroidPermissions(undefined)).not.toContain(
      'android.permission.SYSTEM_ALERT_WINDOW',
    );
    expect(blockedAndroidPermissions('development')).not.toContain(
      'android.permission.SYSTEM_ALERT_WINDOW',
    );
    for (const profile of ['preview', 'store-test', 'production']) {
      expect(blockedAndroidPermissions(profile)).toContain(
        'android.permission.SYSTEM_ALERT_WINDOW',
      );
    }
  });
});
