import { SUPPORT_EMAIL, supportMailto } from './support';

describe('D80: the support address', () => {
  it('D80: is one plain email address', () => {
    expect(SUPPORT_EMAIL).toMatch(/^[a-z0-9._-]+@[a-z0-9.-]+\.[a-z]+$/);
  });

  it('D80: the mail link carries only a subject, nothing about the user', () => {
    expect(supportMailto('help@example.org')).toBe('mailto:help@example.org?subject=Bible%20Steps');
    expect(supportMailto()).toBe(`mailto:${SUPPORT_EMAIL}?subject=Bible%20Steps`);
  });
});
