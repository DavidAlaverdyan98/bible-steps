import {
  constantProblems,
  rawEnvFrom,
  REQUIRED_SETTINGS,
  settingsCheckRuns,
  settingsProblems,
} from './releaseSettings';

import { INVITE_DOMAIN } from '../src/config/inviteDomain';
import { DELETE_ACCOUNT_URL, PRIVACY_URL, TERMS_URL } from '../src/config/site';
import { SUPPORT_EMAIL } from '../src/config/support';

const real = {
  EXPO_PUBLIC_CONTENT_CHANNEL: 'production',
  EXPO_PUBLIC_SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abc123',
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '123-web.apps.googleusercontent.com',
  EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: '123-ios.apps.googleusercontent.com',
};

describe('release settings (D103)', () => {
  it('D103: a store build with every real setting passes', () => {
    expect(settingsProblems(real)).toEqual([]);
  });

  it('D103: each missing or empty setting fails the build, named without its value', () => {
    for (const name of REQUIRED_SETTINGS) {
      expect(settingsProblems({ ...real, [name]: undefined })).toContain(`${name} is not set`);
      expect(settingsProblems({ ...real, [name]: '  ' })).toContain(`${name} is not set`);
    }
  });

  it('D103: a .example placeholder fails the build, the feedback link too', () => {
    const problems = settingsProblems({
      ...real,
      EXPO_PUBLIC_SUPABASE_URL: 'https://biblesteps.example',
      EXPO_PUBLIC_FEEDBACK_URL: 'https://forms.example.com/x',
    });
    expect(problems).toContain('EXPO_PUBLIC_SUPABASE_URL is still a placeholder (.example)');
    expect(problems).toContain('EXPO_PUBLIC_FEEDBACK_URL is still a placeholder (.example)');
    expect(problems.join('\n')).not.toContain('biblesteps.example');
  });

  it('D81: a local Supabase address fails a store build', () => {
    expect(
      settingsProblems({ ...real, EXPO_PUBLIC_SUPABASE_URL: 'http://192.168.1.20:54321' }),
    ).toContain('EXPO_PUBLIC_SUPABASE_URL is not a cloud https:// address');
  });

  it('AGENTS.md 6: a secret key fails the build and is never repeated', () => {
    const problems = settingsProblems({
      ...real,
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_shh',
    });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join('\n')).not.toContain('sb_secret_shh');
  });

  it('D80, D20: the support email and invite domain fail while they are placeholders', () => {
    expect(
      constantProblems({ SUPPORT_EMAIL: 'support@biblesteps.example', INVITE_DOMAIN: 'x.am' }),
    ).toEqual(['SUPPORT_EMAIL is still a placeholder (.example)']);
  });

  it('D107: the real support email, site domain and page links pass', () => {
    expect(
      constantProblems({
        SUPPORT_EMAIL,
        INVITE_DOMAIN,
        PRIVACY_URL,
        TERMS_URL,
        DELETE_ACCOUNT_URL,
      }),
    ).toEqual([]);
    expect(constantProblems({ PRIVACY_URL: 'https://biblesteps.example/privacy' })).toEqual([
      'PRIVACY_URL is still a placeholder (.example)',
    ]);
  });

  it('D103: reads only the app settings from the process environment', () => {
    expect(rawEnvFrom({ ...real, PATH: '/bin', SUPABASE_SECRET: 'x' })).toEqual(
      expect.not.objectContaining({ PATH: expect.anything() }),
    );
    expect(settingsProblems(rawEnvFrom(real))).toEqual([]);
  });

  it('D102: runs in EAS for production and store-test builds, by hand only when asked', () => {
    expect(settingsCheckRuns(true, 'production', false)).toBe(true);
    expect(settingsCheckRuns(true, 'store-test', false)).toBe(true);
    expect(settingsCheckRuns(true, 'preview', false)).toBe(false);
    expect(settingsCheckRuns(true, 'development', false)).toBe(false);
    expect(settingsCheckRuns(false, undefined, false)).toBe(false);
    expect(settingsCheckRuns(false, undefined, true)).toBe(true);
  });
});
