import { useEffect, useRef, useState } from 'react';

import type { ChallengeSummary } from '@/api/challengesApi';

import {
  loadChallenges,
  useChallenges,
  type ChallengesData,
  type ChallengesDeps,
  type ChallengesError,
} from './challengesFlow';
import { useShownChallenges } from './useShownChallenges';

/** What the challenge screen can show for an ID (audit issue 15). */
export type ChallengeLookup =
  | { kind: 'found'; challenge: ChallengeSummary }
  | { kind: 'loading' }
  | { kind: 'failed'; error: ChallengesError }
  | { kind: 'gone' };

/**
 * A challenge opened from a notification may not be in memory yet: the app was closed (the list
 * is never saved, D77) or the challenge is new. It is "gone" only after a load since the screen
 * opened has finished without it.
 */
export function challengeLookup(
  found: ChallengeSummary | null,
  list: Pick<ChallengesData, 'status' | 'error'>,
  loadedSinceOpen: boolean,
): ChallengeLookup {
  if (found) return { kind: 'found', challenge: found };
  if (!loadedSinceOpen || list.status === 'loading') return { kind: 'loading' };
  if (list.status === 'error') return { kind: 'failed', error: list.error ?? 'failed' };
  return { kind: 'gone' };
}

/** The challenge with this ID; loads the list once when it isn't in memory. */
export function useChallengeLookup(
  id: string | undefined,
  deps: ChallengesDeps | null,
): { lookup: ChallengeLookup; retry: () => void } {
  const shown = useShownChallenges();
  const status = useChallenges((s) => s.status);
  const error = useChallenges((s) => s.error);
  const found = shown.find((c) => c.id === id) ?? null;
  const missing = found === null;
  const startedFor = useRef<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  useEffect(() => {
    if (!missing || !deps || id === undefined || startedFor.current === id) return;
    startedFor.current = id;
    void loadChallenges(deps).finally(() => setLoadedFor(id));
  }, [missing, deps, id]);

  const retry = () => {
    if (deps) void loadChallenges(deps);
  };
  return { lookup: challengeLookup(found, { status, error }, loadedFor === id), retry };
}
