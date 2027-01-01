import { useEffect } from 'react';

import { appSyncSources } from '@/data/syncSources';
import { useFakeStore } from '@/features/support/useSupport';
import { useAccount } from '@/state/account';

import { appHeroes, heroesSource } from './appHeroes';

/**
 * D108: Bible Heroes in the background. Listens to the store (purchases left open are checked
 * again), and asks the server for the current access at start, when the app comes to the front,
 * when the network comes back and whenever the account changes (sign-in claims a purchase on this
 * phone, sign-out forgets access). Renders nothing.
 */
export function HeroesBoot() {
  const fake = useFakeStore();
  const account = useAccount((s) => (s.consent === 'none' ? s.userId : null));
  const signedIn = useAccount((s) => s.userId);

  useEffect(() => {
    const flow = appHeroes();
    const source = heroesSource();
    const stop = source?.start(flow.handleProof, flow.handleStoreError);
    return () => stop?.();
  }, [fake]);

  useEffect(() => {
    const flow = appHeroes();
    void flow.refresh();
    const check = () => void flow.refresh();
    const stops = [appSyncSources.onForeground(check), appSyncSources.onNetworkBack(check)];
    return () => stops.forEach((stop) => stop());
  }, [fake, account, signedIn]);

  return null;
}
