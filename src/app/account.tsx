import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { err } from '@/lib/result';
import { AccountScreen } from '@/features/account/AccountScreen';
import { deleteAccount, signOut, unsavedBeforeSignOut } from '@/features/account/accountFlow';
import { accountDeps, emailAuthApi } from '@/features/account/appAccount';
import { warnsBeforeDelete } from '@/domain/support.ts';
import { supportSource, useSupportInfo } from '@/features/support/useSupport';
import { useAccount } from '@/state/account';

/** S13: Me → Account. Sign-out and deletion both go back to S01. */
export default function AccountRoute() {
  const email = useAccount((s) => s.email);
  const deps = accountDeps();
  // D105: Change password only for accounts made with email and password.
  const [usesPassword, setUsesPassword] = useState(false);
  useEffect(() => {
    void emailAuthApi()?.usesPassword().then(setUsesPassword);
  }, []);
  const toStart = () => router.replace('/onboarding');
  // D92: a monthly plan that will renew isn't stopped by deleting: warn and link to the store.
  const { t } = useTranslation();
  const support = useSupportInfo();
  const plan = support.plan;
  const renewingSupport =
    plan && warnsBeforeDelete(support.status)
      ? {
          storeName: t(plan.store === 'google' ? 'support.storeGoogle' : 'support.storeApple'),
          onCancel: () => void supportSource.manage(plan.store),
        }
      : null;
  return (
    <AccountScreen
      email={email}
      unsavedCount={() => (deps ? unsavedBeforeSignOut(deps) : Promise.resolve(0))}
      signOut={() => (deps ? signOut(deps) : Promise.resolve())}
      onSignedOut={toStart}
      onChangePassword={usesPassword ? () => router.push('/change-password') : undefined}
      deleteAccount={() =>
        deps ? deleteAccount(deps) : Promise.resolve(err({ kind: 'not_configured' as const }))
      }
      onDeleted={toStart}
      renewingSupport={renewingSupport}
    />
  );
}
