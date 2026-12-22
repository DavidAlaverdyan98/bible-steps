import { useEffect, useState } from 'react';

import { hasFailed, onFailure } from './hydrationErrors';
import { useAccount } from './account';
import { useLampChoice } from './lampChoice';
import { useProgress } from './progress';
import { useServer } from './server';
import { useSettings } from './settings';

const stores = [useSettings, useProgress, useAccount, useServer, useLampChoice];
const allHydrated = () =>
  stores.every((s) => s.persist.hasHydrated() || hasFailed(s.persist.getOptions().name ?? ''));

/** True once every saved store has loaded from the phone. The splash screen waits for it. */
export function useHydrated(): boolean {
  const [ready, setReady] = useState(allHydrated);
  useEffect(() => {
    const check = () => setReady(allHydrated());
    const stops = [...stores.map((s) => s.persist.onFinishHydration(check)), onFailure(check)];
    check();
    return () => stops.forEach((stop) => stop());
  }, []);
  return ready;
}
