import { INVITE_DOMAIN } from '@/config/inviteDomain';
import { inviteCodeFromLink } from '@/domain/inviteLink.ts';

/**
 * Incoming links (D20, D77): https://<domain>/i/<code> and biblesteps://invite/<code> both open the
 * invite route (S22). Every other link goes through unchanged.
 */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    const code = inviteCodeFromLink(path, INVITE_DOMAIN);
    return code ? `/invite/${code}` : path;
  } catch {
    return path;
  }
}
