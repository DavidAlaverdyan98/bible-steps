import { parseEnv } from './env';

describe('parseEnv', () => {
  it('D27: an unset content channel means production', () => {
    expect(parseEnv({})).toEqual({
      ok: true,
      value: { env: { contentChannel: 'production', feedbackUrl: undefined }, warnings: [] },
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
        contentChannel: 'preview',
        feedbackUrl: undefined,
      });
      expect(result.ok && result.value.warnings.join()).toContain('EXPO_PUBLIC_FEEDBACK_URL');
      expect(result.ok && result.value.warnings.join()).not.toContain(url); // the value isn't logged
    },
  );

  it('D27: a bad channel is still an error, even with a bad feedback link', () => {
    const result = parseEnv({ EXPO_PUBLIC_CONTENT_CHANNEL: 'dev', EXPO_PUBLIC_FEEDBACK_URL: 'x' });
    expect(!result.ok && result.error).toContain('EXPO_PUBLIC_CONTENT_CHANNEL');
  });
});
