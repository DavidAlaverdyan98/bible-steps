import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { DevProgressPanel } from '@/features/dev/DevProgressPanel';
import { MeScreen } from '@/features/me/MeScreen';
import { Button } from '@/ui/Button';

export default function MeTab() {
  const { t } = useTranslation();
  return (
    <MeScreen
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
