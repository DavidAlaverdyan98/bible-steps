import { router } from 'expo-router';

import { useCanSaveProgress } from '@/features/account/signUpGate';
import { MeScreen } from '@/features/me/MeScreen';
import { useSupportOffered, useSupportStoreOn } from '@/features/support/useSupport';
import { useAccount } from '@/state/account';

/** S10: Me. The gear and "All settings" open Settings (D87). */
export default function MeTab() {
  const signedIn = useAccount((s) => s.consent === 'none');
  const username = useAccount((s) => s.username);
  const avatarId = useAccount((s) => s.avatarId);
  // D92, D106: the Support card wherever the support screen exists (this store on, signed in). It
  // no longer waits for the store's prices: the screen says when they can't load ("Try again").
  const supportOffered = useSupportOffered();
  // D104: without an account, "Save your progress", and Support asks for an account first.
  const canSave = useCanSaveProgress();
  const supportStoreOn = useSupportStoreOn();
  const toSignUp = () => router.push('/sign-up');
  return (
    <MeScreen
      username={signedIn ? username : undefined}
      avatarId={signedIn ? avatarId : null}
      onOpenProfile={signedIn ? () => router.push('/profile/edit') : undefined}
      onOpenSettings={() => router.push('/settings')}
      onOpenLamps={() => router.push('/support/lamps')}
      onOpenSupport={
        supportOffered
          ? () => router.push('/support')
          : canSave && supportStoreOn
            ? toSignUp
            : undefined
      }
      onSaveProgress={canSave ? toSignUp : undefined}
    />
  );
}
