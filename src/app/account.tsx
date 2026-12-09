import { router } from 'expo-router';

import { err } from '@/lib/result';
import { AccountScreen } from '@/features/account/AccountScreen';
import { deleteAccount, signOut, unsavedBeforeSignOut } from '@/features/account/accountFlow';
import { accountDeps } from '@/features/account/appAccount';
import { useAccount } from '@/state/account';

/** S13: Me → Account. Sign-out and deletion both go back to S01. */
export default function AccountRoute() {
  const email = useAccount((s) => s.email);
  const deps = accountDeps();
  const toStart = () => router.replace('/onboarding');
  return (
    <AccountScreen
      email={email}
      unsavedCount={() => (deps ? unsavedBeforeSignOut(deps) : Promise.resolve(0))}
      signOut={() => (deps ? signOut(deps) : Promise.resolve())}
      onSignedOut={toStart}
      deleteAccount={() =>
        deps ? deleteAccount(deps) : Promise.resolve(err({ kind: 'not_configured' as const }))
      }
      onDeleted={toStart}
    />
  );
}
