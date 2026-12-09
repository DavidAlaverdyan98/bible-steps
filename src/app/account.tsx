import { router } from 'expo-router';

import { AccountScreen } from '@/features/account/AccountScreen';
import { signOut, unsavedBeforeSignOut } from '@/features/account/accountFlow';
import { accountDeps } from '@/features/account/appAccount';
import { useAccount } from '@/state/account';

/** S13: Me → Account. */
export default function AccountRoute() {
  const email = useAccount((s) => s.email);
  const deps = accountDeps();
  return (
    <AccountScreen
      email={email}
      unsavedCount={() => (deps ? unsavedBeforeSignOut(deps) : Promise.resolve(0))}
      signOut={() => (deps ? signOut(deps) : Promise.resolve())}
      onSignedOut={() => router.replace('/onboarding')}
    />
  );
}
