import type { Backend } from '@/api/backend';

/**
 * D92: saves "Show my badge to others" through update-profile, refreshing the session once on
 * 401. True when the server saved it; false otherwise (offline, an older server that doesn't know
 * the setting, no accounts in this build), so the switch goes back.
 */
export async function saveBadgeVisible(
  backend: Pick<Backend, 'updateProfile' | 'refreshSession'> | null,
  visible: boolean,
): Promise<boolean> {
  if (!backend) return false;
  let reply = await backend.updateProfile({ showSupporterBadge: visible });
  if (!reply.ok && reply.error.kind === 'unauthorized') {
    const fresh = await backend.refreshSession();
    if (!fresh.ok) return false;
    reply = await backend.updateProfile({ showSupporterBadge: visible });
  }
  return reply.ok && reply.value.showSupporterBadge === visible;
}
