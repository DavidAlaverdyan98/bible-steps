import { router } from 'expo-router';

import { MeScreen } from '@/features/me/MeScreen';
import { useSupportOffered } from '@/features/support/useSupport';
import { useAccount } from '@/state/account';

/** S10: Me. The gear and "All settings" open Settings (D87). */
export default function MeTab() {
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);
  // D92: the Support card only where the support screen exists (this store on) and the store
  // sells at least one amount: no products or no payments here, no card.
  const supportOffered = useSupportOffered();
  return (
    <MeScreen
      username={signedIn ? username : undefined}
      avatarId={signedIn ? avatarId : null}
      onOpenProfile={signedIn ? () => router.push('/profile/edit') : undefined}
      onOpenSettings={() => router.push('/settings')}
      onOpenLamps={() => router.push('/support/lamps')}
      onOpenSupport={supportOffered ? () => router.push('/support') : undefined}
    />
  );
}
