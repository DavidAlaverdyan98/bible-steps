import { INVITE_DOMAIN } from '@/config/inviteDomain';
import { isOldCoursePage } from '@/config/oldLinks';
import { inviteCodeFromLink } from '@/domain/inviteLink.ts';

/**
 * Incoming links (D20, D77): https://<domain>/i/<code> and biblesteps://invite/<code> both open the
 * invite route (S22). A link to the old course page opens Home (D106). Every other link goes
 * through unchanged.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const code = inviteCodeFromLink(path, INVITE_DOMAIN);
    if (code) return `/invite/${code}`;
    return isOldCoursePage(path) ? '/' : path;
  } catch {
    return path;
  }
}
