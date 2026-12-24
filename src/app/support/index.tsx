import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import * as WebBrowser from 'expo-web-browser';

import { env } from '@/config/env';
import { SupportScreen } from '@/features/support/SupportScreen';
import {
  phoneStore,
  supportSource,
  useSupportInfo,
  useSupportScreensOpen,
} from '@/features/support/useSupport';
import { log } from '@/lib/log';

/**
 * D92: the support screen, opened from Me and My lamps (never during a lesson). With the support
 * flag or this phone's store switched off, it doesn't exist, even from a link: back to Me.
 */
export default function SupportRoute() {
  const open = useSupportScreensOpen();
  const info = useSupportInfo();
  const offers = supportSource.useOffers();
  const store = phoneStore();
  // The store's prices, asked for each time the screen opens.
  useEffect(() => {
    if (open) supportSource.reloadOffers();
  }, [open]);
  if (!open || store === null) return <Redirect href="/me" />;
  return (
    <SupportScreen
      info={info}
      offers={offers}
      store={store}
      onBuy={supportSource.buy}
      onRestore={supportSource.restore}
      onReload={supportSource.reloadOffers}
      onDone={(done) => {
        const changed = done.kind === 'monthly' && info.plan?.store === store;
        router.replace({
          pathname: '/support/thanks',
          params: {
            kind: done.kind,
            ...(done.lamp ? { lamp: done.lamp } : {}),
            ...(changed ? { changed: '1' } : {}),
          },
        });
      }}
      onOpenLink={(url) => {
        WebBrowser.openBrowserAsync(url).catch(() =>
          log.warn('A document link could not be opened'),
        );
      }}
      termsUrl={env.termsUrl}
      privacyUrl={env.privacyUrl}
      onBack={() => router.back()}
    />
  );
}
