import { INVITE_DOMAIN } from './inviteDomain';
import { DELETE_ACCOUNT_URL, PRIVACY_URL, SITE_DOMAIN, SITE_URL, TERMS_URL } from './site';
import { SUPPORT_EMAIL } from './support';

describe('D107: the real addresses, each set once', () => {
  it('D107: the website is bible.day-step.com, and invite links use the same domain', () => {
    expect(SITE_DOMAIN).toBe('bible.day-step.com');
    expect(SITE_URL).toBe('https://bible.day-step.com');
    expect(INVITE_DOMAIN).toBe(SITE_DOMAIN);
  });

  it('D107, R27, R28: privacy, terms and account deletion are pages on the website', () => {
    expect(PRIVACY_URL).toBe('https://bible.day-step.com/privacy');
    expect(TERMS_URL).toBe('https://bible.day-step.com/terms');
    expect(DELETE_ACCOUNT_URL).toBe('https://bible.day-step.com/delete-account');
  });

  it('D80, D107: the support address is help@day-step.com', () => {
    expect(SUPPORT_EMAIL).toBe('help@day-step.com');
  });
});
