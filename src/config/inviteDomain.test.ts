import { INVITE_DOMAIN, inviteLinkConfig } from './inviteDomain';

describe('invite-link native config', () => {
  it('D20, D77: iOS associates the domain and Android verifies https links under /i/', () => {
    const config = inviteLinkConfig('biblesteps.example');
    expect(config.associatedDomains).toEqual(['applinks:biblesteps.example']);
    expect(config.intentFilters).toEqual([
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: 'biblesteps.example', pathPrefix: '/i/' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ]);
  });

  it('D77: the domain is a bare host name (no scheme, path or port)', () => {
    expect(INVITE_DOMAIN).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
  });
});
