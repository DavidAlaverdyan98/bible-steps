import { useMemo } from 'react';

import type { ChallengeSummary } from '@/api/challengesApi';
import { counted } from '@/domain/pace.ts';
import { useProgress } from '@/state/progress';

import { useChallenges, withPreview } from './challengesFlow';

/** The challenges as screens show them: the server's numbers plus this phone's unsent results (R29). */
export function useShownChallenges(): ChallengeSummary[] {
  const challenges = useChallenges((s) => s.challenges);
  const results = useProgress((s) => s.results);
  return useMemo(() => {
    // D71: not those the server will find too fast or over the hourly limit.
    const pending = counted(results).filter((r) => r.sync === 'pending');
    return challenges.map((c) => withPreview(c, pending));
  }, [challenges, results]);
}
