import { useEffect } from 'react';

import { useAccount } from '@/state/account';

import { appPayments } from './appSupport';
import { useFakeStore, useSupportEnabled, useSupportScreensOpen } from './useSupport';

/**
 * D92: real payments in the background. With support on and someone signed in, it reads their
 * support from the server; with this phone's store on, it also asks the store for prices (the
 * support screen shows them, or "Try again" when there are none, D106), listens to the store and checks any purchase left
 * open (the app closed or went offline after paying), also on a new phone. Renders nothing.
 * Builds using the test payment source (development, preview, D106) skip it.
 */
export function SupportPaymentsBoot() {
  const enabled = useSupportEnabled();
  const storeOpen = useSupportScreensOpen();
  const fake = useFakeStore();
  const userId = useAccount((s) => (s.consent === 'none' ? s.userId : null));

  useEffect(() => {
    const payments = appPayments();
    payments.forget();
    if (fake || !enabled || userId === null) return;
    if (!storeOpen) {
      void payments.refresh();
      return;
    }
    const stop = payments.start();
    void payments.loadOffers();
    void payments.resume();
    return stop;
  }, [fake, enabled, storeOpen, userId]);

  return null;
}
