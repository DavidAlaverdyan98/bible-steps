import * as fc from 'fast-check';

import { inviteCodeFromLink, inviteUrl, isInviteCode } from './inviteLink.ts';

const DOMAIN = 'biblesteps.example';
const CODE = 'aB3_x-9Qz0LmNoPqRsTuVw';

describe('invite links', () => {
  it('D20: an invite URL is https://<domain>/i/<code>', () => {
    expect(inviteUrl(DOMAIN, CODE)).toBe(`https://${DOMAIN}/i/${CODE}`);
  });

  it('D20: reads the code from the universal link / app link', () => {
    expect(inviteCodeFromLink(`https://${DOMAIN}/i/${CODE}`, DOMAIN)).toBe(CODE);
    expect(inviteCodeFromLink(`https://${DOMAIN}/i/${CODE}/`, DOMAIN)).toBe(CODE);
    expect(inviteCodeFromLink(`https://${DOMAIN}/i/${CODE}?utm=x#top`, DOMAIN)).toBe(CODE);
    expect(inviteCodeFromLink(`HTTPS://BibleSteps.Example/i/${CODE}`, DOMAIN)).toBe(CODE);
  });

  it('D20: reads the code from the biblesteps:// fallback', () => {
    expect(inviteCodeFromLink(`biblesteps://invite/${CODE}`, DOMAIN)).toBe(CODE);
    expect(inviteCodeFromLink(`biblesteps:///invite/${CODE}`, DOMAIN)).toBe(CODE);
  });

  it('D20, D77: reads the code from the bare path Expo Router hands over', () => {
    expect(inviteCodeFromLink(`/i/${CODE}`, DOMAIN)).toBe(CODE);
    expect(inviteCodeFromLink(`/invite/${CODE}`, DOMAIN)).toBe(CODE);
    expect(inviteCodeFromLink(`i/${CODE}`, DOMAIN)).toBe(CODE);
  });

  it('D77: a link to another site, another path or a bad code is not an invite', () => {
    expect(inviteCodeFromLink(`https://evil.example/i/${CODE}`, DOMAIN)).toBeNull();
    expect(inviteCodeFromLink(`https://${DOMAIN}.evil.example/i/${CODE}`, DOMAIN)).toBeNull();
    expect(inviteCodeFromLink(`http://${DOMAIN}/i/${CODE}`, DOMAIN)).toBeNull();
    expect(inviteCodeFromLink(`https://${DOMAIN}/x/${CODE}`, DOMAIN)).toBeNull();
    expect(inviteCodeFromLink(`https://${DOMAIN}/i/`, DOMAIN)).toBeNull();
    expect(inviteCodeFromLink(`https://${DOMAIN}/i/${CODE}/more`, DOMAIN)).toBeNull();
    expect(inviteCodeFromLink(`https://${DOMAIN}/i/bad%20code`, DOMAIN)).toBeNull();
    expect(inviteCodeFromLink(`biblesteps://lesson/${CODE}`, DOMAIN)).toBeNull();
    expect(inviteCodeFromLink('/', DOMAIN)).toBeNull();
    expect(inviteCodeFromLink('', DOMAIN)).toBeNull();
  });

  it('D20: a code is 1–64 letters, digits, _ or - (as the friends function checks)', () => {
    expect(isInviteCode(CODE)).toBe(true);
    expect(isInviteCode('a'.repeat(64))).toBe(true);
    expect(isInviteCode('a'.repeat(65))).toBe(false);
    expect(isInviteCode('')).toBe(false);
    expect(isInviteCode('a/b')).toBe(false);
    expect(isInviteCode('a.b')).toBe(false);
  });

  it('D20: every code the server can make survives the round trip', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-Za-z0-9_-]{1,64}$/), (code) => {
        expect(inviteCodeFromLink(inviteUrl(DOMAIN, code), DOMAIN)).toBe(code);
      }),
    );
  });
});
