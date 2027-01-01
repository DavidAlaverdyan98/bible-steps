import { parseEnv, previewToolsShown, type Env } from './env';

const NO_ACCOUNT_ENV: Omit<Env, 'contentChannel'> = {
  feedbackUrl: undefined,
  supabase: undefined,
  googleWebClientId: undefined,
  googleIosClientId: undefined,
  privacyUrl: undefined,
  termsUrl: undefined,
  storeTest: false,
};

describe('store-test builds (D102)', () => {
  it('D102: only EXPO_PUBLIC_BUILD_PROFILE=store-test makes a store-test build', () => {
    const storeTest = (value: string | undefined) => {
      const result = parseEnv({ EXPO_PUBLIC_BUILD_PROFILE: value });
      return result.ok && result.value.env.storeTest;
    };
    expect(storeTest('store-test')).toBe(true);
    expect(storeTest(undefined)).toBe(false);
    expect(storeTest('')).toBe(false);
    expect(storeTest('production')).toBe(false);
    expect(storeTest('preview')).toBe(false);
  });

  it('D102: store-test and production builds show no preview tools; preview builds do', () => {
    expect(previewToolsShown({ contentChannel: 'preview', storeTest: true })).toBe(false);
    expect(previewToolsShown({ contentChannel: 'production', storeTest: false })).toBe(false);
    expect(previewToolsShown({ contentChannel: 'preview', storeTest: false })).toBe(true);
    expect(previewToolsShown({ contentChannel: 'development', storeTest: false })).toBe(true);
  });
});

describe('parseEnv', () => {
  it('D27: an unset content channel means production', () => {
    expect(parseEnv({})).toEqual({
      ok: true,
      value: { env: { ...NO_ACCOUNT_ENV, contentChannel: 'production' }, warnings: [] },
    });
  });

  it('D27: an empty content channel also means production', () => {
    const result = parseEnv({ EXPO_PUBLIC_CONTENT_CHANNEL: '' });
    expect(result.ok && result.value.env.contentChannel).toBe('production');
  });

  it.each(['development', 'preview', 'production'])('D27: accepts the channel %s', (channel) => {
    const result = parseEnv({ EXPO_PUBLIC_CONTENT_CHANNEL: channel });
    expect(result.ok && result.value.env.contentChannel).toBe(channel);
  });

  it.each(['dev', 'Production', 'staging'])(
    'D27: rejects the unknown channel %s with an error naming the variable',
    (channel) => {
      const result = parseEnv({ EXPO_PUBLIC_CONTENT_CHANNEL: channel });
      expect(result.ok).toBe(false);
      expect(!result.ok && result.error).toContain('EXPO_PUBLIC_CONTENT_CHANNEL');
      expect(!result.ok && result.error).toContain(channel);
    },
  );

  it('keeps a valid feedback link', () => {
    const url = 'https://forms.example.com/feedback';
    const result = parseEnv({ EXPO_PUBLIC_FEEDBACK_URL: url });
    expect(result.ok && result.value.env.feedbackUrl).toBe(url);
  });

  it('treats an empty feedback link as unset', () => {
    const result = parseEnv({ EXPO_PUBLIC_FEEDBACK_URL: '' });
    expect(result.ok && result.value.env.feedbackUrl).toBeUndefined();
  });

  it.each(['not a link', 'http://forms.example.com/feedback', '<form link>'])(
    'D44: drops the bad feedback link %s with a warning naming the variable, and keeps going',
    (url) => {
      const result = parseEnv({
        EXPO_PUBLIC_CONTENT_CHANNEL: 'preview',
        EXPO_PUBLIC_FEEDBACK_URL: url,
      });
      expect(result.ok && result.value.env).toEqual({
        ...NO_ACCOUNT_ENV,
        contentChannel: 'preview',
      });
      expect(result.ok && result.value.warnings.join()).toContain('EXPO_PUBLIC_FEEDBACK_URL');
      expect(result.ok && result.value.warnings.join()).not.toContain(url); // the value isn't logged
    },
  );

  it('D27: a bad channel is still an error, even with a bad feedback link', () => {
    const result = parseEnv({ EXPO_PUBLIC_CONTENT_CHANNEL: 'dev', EXPO_PUBLIC_FEEDBACK_URL: 'x' });
    expect(!result.ok && result.error).toContain('EXPO_PUBLIC_CONTENT_CHANNEL');
  });

  // Accounts need the project and both document links (R27).
  const supabase = {
    EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_123',
    EXPO_PUBLIC_PRIVACY_URL: 'https://example.com/privacy',
    EXPO_PUBLIC_TERMS_URL: 'https://example.com/terms',
  };

  it('R25: reads the Supabase project, Google client IDs and the two document links', () => {
    const result = parseEnv({
      ...supabase,
      EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: 'web.apps.googleusercontent.com',
      EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: 'ios.apps.googleusercontent.com',
      EXPO_PUBLIC_PRIVACY_URL: 'https://example.com/privacy',
      EXPO_PUBLIC_TERMS_URL: 'https://example.com/terms',
    });
    expect(result.ok && result.value).toEqual({
      env: {
        contentChannel: 'production',
        feedbackUrl: undefined,
        supabase: { url: 'https://abc.supabase.co', publishableKey: 'sb_publishable_123' },
        googleWebClientId: 'web.apps.googleusercontent.com',
        googleIosClientId: 'ios.apps.googleusercontent.com',
        privacyUrl: 'https://example.com/privacy',
        termsUrl: 'https://example.com/terms',
        storeTest: false,
      },
      warnings: [],
    });
  });

  it('D44: a local Supabase over http (a PC on the same Wi-Fi) is allowed', () => {
    const result = parseEnv({ ...supabase, EXPO_PUBLIC_SUPABASE_URL: 'http://192.168.1.20:54321' });
    expect(result.ok && result.value.env.supabase?.url).toBe('http://192.168.1.20:54321');
  });

  it.each([
    { EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' },
    { EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_123' },
    { ...supabase, EXPO_PUBLIC_SUPABASE_URL: 'abc.supabase.co' },
  ])(
    'D44: an incomplete Supabase setting turns accounts off with a warning, not a crash',
    (raw) => {
      const result = parseEnv(raw);
      expect(result.ok && result.value.env.supabase).toBeUndefined();
      const warnings = result.ok ? result.value.warnings.join() : '';
      expect(warnings).toContain('EXPO_PUBLIC_SUPABASE');
      expect(warnings).not.toContain('sb_publishable_123');
    },
  );

  it('D44: a bad privacy or terms link is dropped with a warning naming the variable', () => {
    const result = parseEnv({
      EXPO_PUBLIC_PRIVACY_URL: 'http://x',
      EXPO_PUBLIC_TERMS_URL: 'terms',
    });
    expect(result.ok && [result.value.env.privacyUrl, result.value.env.termsUrl]).toEqual([
      undefined,
      undefined,
    ]);
    const warnings = result.ok ? result.value.warnings.join() : '';
    expect(warnings).toContain('EXPO_PUBLIC_PRIVACY_URL');
    expect(warnings).toContain('EXPO_PUBLIC_TERMS_URL');
  });
  it('R27: without both document links, accounts are off (the boxes must link to them)', () => {
    const result = parseEnv({ ...supabase, EXPO_PUBLIC_TERMS_URL: '' });
    expect(result.ok && result.value.env.supabase).toBeUndefined();
    expect(result.ok && result.value.warnings.join()).toContain('EXPO_PUBLIC_TERMS_URL');
  });

  it.each([
    'sb_secret_abc123',
    // A legacy JWT key whose payload says {"role":"service_role"}.
    `x.${Buffer.from('{"role":"service_role"}').toString('base64url')}.y`,
  ])('AGENTS 6: a secret key pasted as the publishable one turns accounts off', (key) => {
    const result = parseEnv({ ...supabase, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key });
    expect(result.ok && result.value.env.supabase).toBeUndefined();
    const warnings = result.ok ? result.value.warnings.join() : '';
    expect(warnings).toContain('secret');
    expect(warnings).not.toContain(key);
  });
});
