import { useMemo } from 'react';
import { Linking, Platform } from 'react-native';
import { useStore } from 'zustand';

import { storeForPlatform } from '@/domain/supportOffers.ts';
import { supportView, type SupportSummary } from '@/domain/supportPayments.ts';
import { supportApi } from '@/features/account/appAccount';
import { deviceTimeZone } from '@/lib/clock';
import { log } from '@/lib/log';
import { useAccount } from '@/state/account';
import { LAMP_STYLES, type LampStyleId } from '@/ui/hero/lampStyles';

import { loadStorePort } from './loadStore';
import { manageUrl } from './manageLink';
import { createPayments, type Payments } from './payments';
import type { SupportInfo, SupportSource } from './supportSource';

/* D92: the real support source: this phone's store (expo-iap) and our server (verify-support,
   get_support_status). The amount shown for the plan comes from the server's plan ID. */

const NONE: SupportSummary = {
  isSupporter: false,
  store: null,
  planId: null,
  isCancelled: false,
  paidUntil: null,
  lamps: [],
  badgeVisible: false,
};

let payments: Payments | null = null;

/** The app's one payments object, made on first use. */
export function appPayments(): Payments {
  if (!payments) {
    const store = storeForPlatform(Platform.OS);
    payments = createPayments({
      // Null without a store, in Expo Go or in an older build without the payment module.
      port: store ? loadStorePort(store) : null,
      api: supportApi(),
      userId: () => {
        const { consent, userId } = useAccount.getState();
        return consent === 'none' ? userId : null;
      },
    });
  }
  return payments;
}

const isLamp = (id: string): id is LampStyleId => LAMP_STYLES.some((s) => s.id === id);

export function toSupportInfo(summary: SupportSummary, timeZone: string): SupportInfo {
  const view = supportView(summary, timeZone);
  return {
    status: view.status,
    plan: view.plan ? { ...view.plan, currency: 'USD' } : null,
    collected: view.collected.filter(isLamp),
    nextLampOn: view.nextLampOn,
    endsOn: view.endsOn,
    badgeVisible: view.badgeVisible,
  };
}

export const realSupportSource: SupportSource = {
  useInfo: () => {
    const summary = useStore(appPayments().state, (s) => s.summary);
    return useMemo(() => toSupportInfo(summary ?? NONE, deviceTimeZone()), [summary]);
  },
  setBadgeVisible: (visible) => appPayments().setBadgeVisible(visible),
  useOffers: () => useStore(appPayments().state, (s) => s.offers),
  reloadOffers: () => void appPayments().loadOffers(),
  buy: (offer) => appPayments().buy(offer),
  restore: () => appPayments().restore(),
  manage: (store) => {
    const here = storeForPlatform(Platform.OS);
    const port = store === here ? loadStorePort(store) : null;
    const open = port ? port.manage() : Linking.openURL(manageUrl(store)).then(() => undefined);
    return open.then(
      () => true,
      () => {
        log.warn('The store subscription page could not be opened');
        return false;
      },
    );
  },
};
