import { Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { accountDeps } from '@/features/account/appAccount';
import { saveBadgeVisible } from '@/features/support/badgeSetting';
import { MyLampsScreen } from '@/features/support/MyLampsScreen';
import {
  chooseLamp,
  phoneStore,
  supportSource,
  useHeroLamp,
  useSupportEnabled,
  useSupportInfo,
} from '@/features/support/useSupport';

/** D92: My lamps. With the support flag off it doesn't exist: back to Me. */
export default function MyLampsRoute() {
  const enabled = useSupportEnabled();
  const info = useSupportInfo();
  const inUse = useHeroLamp();
  const { t } = useTranslation();
  const planStore = info.plan?.store ?? null;
  const here = phoneStore();
  if (!enabled) return <Redirect href="/me" />;
  return (
    <MyLampsScreen
      info={info}
      inUse={inUse}
      onChoose={chooseLamp}
      onBadgeVisible={async (visible) => {
        const saved = await saveBadgeVisible(accountDeps()?.backend ?? null, visible);
        if (saved) supportSource.setBadgeVisible(visible);
        return saved;
      }}
      onManage={() => (planStore ? supportSource.manage(planStore) : Promise.resolve(false))}
      otherStoreName={
        planStore && planStore !== here
          ? t(planStore === 'google' ? 'support.storeGoogle' : 'support.storeApple')
          : null
      }
      onBack={() => router.back()}
    />
  );
}
