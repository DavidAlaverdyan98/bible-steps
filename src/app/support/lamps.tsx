import { Redirect, router } from 'expo-router';

import { accountDeps } from '@/features/account/appAccount';
import { saveBadgeVisible } from '@/features/support/badgeSetting';
import { openManagePage } from '@/features/support/manageLink';
import { MyLampsScreen } from '@/features/support/MyLampsScreen';
import {
  chooseLamp,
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
      onManage={() => (info.plan ? openManagePage(info.plan.store) : Promise.resolve(false))}
      onBack={() => router.back()}
    />
  );
}
