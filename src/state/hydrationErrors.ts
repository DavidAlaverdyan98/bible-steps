import { log } from '@/lib/log';

/* A store whose loading failed (a listener or migration threw) still counts as loaded, with its
   defaults, so the splash screen never waits forever (D43). */

const failed = new Set<string>();
const listeners = new Set<() => void>();

export function hasFailed(name: string): boolean {
  return failed.has(name);
}

export function onFailure(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** For persist's `onRehydrateStorage`: records a failed load of the store `name`. */
export function reportHydration(name: string) {
  return () => (_state: unknown, error: unknown) => {
    if (error === undefined) return;
    log.warn(`Loading saved "${name}" failed; using defaults (D43)`);
    failed.add(name);
    listeners.forEach((l) => l());
  };
}
