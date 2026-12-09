import type { SessionResult } from '@/domain/types.ts';
import type { createProgressStore } from '@/state/progress';

import type { SyncEngine } from './sync';

/* When the phone syncs by itself (docs/architecture.md, "The phone's sync engine"): a session
   finished, the app came to the front, the network came back. Sign-in and pull-to-refresh call
   the engine directly. The event sources are passed in, so tests can fire them. */

export type TriggerSources = {
  /** Calls `run` when the app comes to the foreground; returns the unsubscribe function. */
  onForeground: (run: () => void) => () => void;
  /** Calls `run` when the network comes back; returns the unsubscribe function. */
  onNetworkBack: (run: () => void) => () => void;
};

const localCount = (results: readonly SessionResult[]) =>
  results.filter((r) => r.sync === 'local').length;

/** Starts following the triggers; returns the function that stops them all. */
export function followSyncTriggers(
  engine: Pick<SyncEngine, 'request'>,
  progress: ReturnType<typeof createProgressStore>,
  sources: TriggerSources,
): () => void {
  const stops = [
    // The lesson player saves a finished session as `local`.
    progress.subscribe((now, before) => {
      if (localCount(now.results) > localCount(before.results)) engine.request();
    }),
    sources.onForeground(engine.request),
    sources.onNetworkBack(engine.request),
  ];
  return () => stops.forEach((stop) => stop());
}

/** expo-network's event: online when connected and the internet isn't known to be unreachable. */
export type NetworkEvent = { isConnected?: boolean; isInternetReachable?: boolean };

/** Turns network events into "came back" calls: online after offline (or after not knowing). */
export function whenBack(run: () => void): (event: NetworkEvent) => void {
  let online: boolean | null = null;
  return (event) => {
    const now = event.isConnected === true && event.isInternetReachable !== false;
    if (now && online !== true) run();
    online = now;
  };
}
