import { router } from 'expo-router';

import { MeScreen } from '@/features/me/MeScreen';
import { useAccount } from '@/state/account';

/** S10: Me. The gear and "All settings" open Settings (D87). */
export default function MeTab() {
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);
  return (
    <MeScreen
      username={signedIn ? username : undefined}
      avatarId={signedIn ? avatarId : null}
      onOpenProfile={signedIn ? () => router.push('/profile/edit') : undefined}
      onOpenSettings={() => router.push('/settings')}
      onOpenLamps={() => router.push('/support/lamps')}
      // D92: opens the support screen built in 4b-2; until then a development-only row that does
      // nothing.
      onOpenSupport={__DEV__ ? () => undefined : undefined}
    />
  );
}
