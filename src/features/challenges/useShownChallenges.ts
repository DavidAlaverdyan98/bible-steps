import { useMemo } from 'react';

import type { ChallengeSummary } from '@/api/challengesApi';
import { useProgress } from '@/state/progress';

import { useChallenges, withPreview } from './challengesFlow';

/** The challenges as screens show them: the server's numbers plus this phone's unsent results (R29). */
export function useShownChallenges(): ChallengeSummary[] {
  const challenges = useChallenges((s) => s.challenges);
  const results = useProgress((s) => s.results);
  return useMemo(() => {
    const pending = results.filter((r) => r.sync === 'pending');
    return challenges.map((c) => withPreview(c, pending));
  }, [challenges, results]);
}
