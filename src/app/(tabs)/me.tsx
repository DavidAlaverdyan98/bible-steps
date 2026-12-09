import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { accountDeps } from '@/features/account/appAccount';
import { DevProgressPanel } from '@/features/dev/DevProgressPanel';
import { MeScreen } from '@/features/me/MeScreen';
import { useAccount } from '@/state/account';
import { Button } from '@/ui/Button';

export default function MeTab() {
  const { t } = useTranslation();
  const signedIn = useAccount((s) => s.consent === 'none');
  const sync = signedIn ? accountDeps()?.sync : undefined;
  return (
    <MeScreen
      onOpenAccount={signedIn ? () => router.push('/account') : undefined}
      onSyncNow={sync ? () => sync.syncNow() : undefined}
      devTools={
        __DEV__ ? (
          <>
            <Button
              label={t('home.devGallery')}
              variant="secondary"
              onPress={() => router.push('/dev/components')}
            />
            <DevProgressPanel />
          </>
        ) : undefined
      }
    />
  );
}
