import { parseEnv } from './env';

describe('parseEnv', () => {
  it('D27: an unset content channel means production', () => {
    expect(parseEnv({})).toEqual({
      ok: true,
      value: { contentChannel: 'production', feedbackUrl: undefined },
    });
  });

  it('D27: an empty content channel also means production', () => {
    const result = parseEnv({ EXPO_PUBLIC_CONTENT_CHANNEL: '' });
    expect(result.ok && result.value.contentChannel).toBe('production');
  });

  it.each(['development', 'preview', 'production'])('D27: accepts the channel %s', (channel) => {
    const result = parseEnv({ EXPO_PUBLIC_CONTENT_CHANNEL: channel });
    expect(result.ok && result.value.contentChannel).toBe(channel);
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
    expect(result.ok && result.value.feedbackUrl).toBe(url);
  });

  it('treats an empty feedback link as unset', () => {
    const result = parseEnv({ EXPO_PUBLIC_FEEDBACK_URL: '' });
    expect(result.ok && result.value.feedbackUrl).toBeUndefined();
  });

  it.each(['not a link', 'http://forms.example.com/feedback'])(
    'rejects the feedback link %s with an error naming the variable',
    (url) => {
      const result = parseEnv({ EXPO_PUBLIC_FEEDBACK_URL: url });
      expect(!result.ok && result.error).toContain('EXPO_PUBLIC_FEEDBACK_URL');
    },
  );
});
