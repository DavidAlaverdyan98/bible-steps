// GENERATED – do not edit. Copied from src/domain/inviteLink.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Invite links (R34, D20, D77): `https://<domain>/i/<code>` as a universal link / app link, with
   the fallback `biblesteps://invite/<code>`. The domain is passed in (src/config/inviteDomain.ts). */

/** D20: the same pattern the friends function accepts for a code. */
const CODE = /^[A-Za-z0-9_-]{1,64}$/;

export function isInviteCode(code: string): boolean {
  return CODE.test(code);
}

/** D20: the link people share. */
export function inviteUrl(domain: string, code: string): string {
  return `https://${domain}/i/${code}`;
}

/** The code in a path like `/i/<code>` or `/invite/<code>`, or null. */
function codeFromPath(path: string): string | null {
  const clean = path.split(/[?#]/)[0] ?? '';
  const match = /^\/?(?:i|invite)\/([^/]+)\/?$/.exec(clean);
  const code = match?.[1];
  return code !== undefined && isInviteCode(code) ? code : null;
}

/**
 * D77: the invite code in an incoming link, or null when the link isn't an invite. Accepts the https
 * link on our domain only, the biblesteps:// fallback, and the bare path Expo Router may hand over.
 */
export function inviteCodeFromLink(link: string, domain: string): string | null {
  const https = /^https:\/\/([^/?#]+)(\/[^?#]*)?/i.exec(link);
  if (https) {
    if (https[1]?.toLowerCase() !== domain.toLowerCase()) return null;
    const path = https[2] ?? '';
    return path.startsWith('/i/') ? codeFromPath(path) : null;
  }
  const scheme = /^biblesteps:\/\/\/?(.*)$/i.exec(link);
  if (scheme) {
    const rest = scheme[1] ?? '';
    return rest.startsWith('invite/') ? codeFromPath(rest) : null;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(link)) return null;
  return codeFromPath(link);
}
