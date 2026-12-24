import { router } from 'expo-router';

import { MeScreen } from '@/features/me/MeScreen';
import { useSupportScreensOpen } from '@/features/support/useSupport';
import { useAccount } from '@/state/account';

/** S10: Me. The gear and "All settings" open Settings (D87). */
export default function MeTab() {
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);
  // D92: "Support Bible Steps" only where the support screen exists (flag and this store on).
  const supportOpen = useSupportScreensOpen();
  return (
    <MeScreen
      username={signedIn ? username : undefined}
      avatarId={signedIn ? avatarId : null}
      onOpenProfile={signedIn ? () => router.push('/profile/edit') : undefined}
      onOpenSettings={() => router.push('/settings')}
      onOpenLamps={() => router.push('/support/lamps')}
      onOpenSupport={supportOpen ? () => router.push('/support') : undefined}
    />
  );
}
