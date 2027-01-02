import { SITE_DOMAIN } from './site.ts';

/**
 * The website domain for invite links (D20, D77, D107). It is the site's domain, set once in
 * site.ts: app.config.ts (iOS associated domain, Android app link) and the app (links it shares
 * and opens) both read this. After changing it, make new builds: the domain is native config (D72).
 */
export const INVITE_DOMAIN = SITE_DOMAIN;

/** D20: invite links live under this path on the domain. */
export const INVITE_PATH_PREFIX = '/i/';

type IntentFilter = {
  action: string;
  autoVerify: boolean;
  data: { scheme: string; host: string; pathPrefix: string }[];
  category: string[];
};

/**
 * The native config that makes `https://<domain>/i/…` open the app: an iOS associated domain and
 * an Android intent filter with autoVerify. Used by app.config.ts at build time.
 */
export function inviteLinkConfig(domain: string): {
  associatedDomains: string[];
  intentFilters: IntentFilter[];
} {
  return {
    associatedDomains: [`applinks:${domain}`],
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: domain, pathPrefix: INVITE_PATH_PREFIX }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  };
}
