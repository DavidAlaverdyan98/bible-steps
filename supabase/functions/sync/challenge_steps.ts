import { recountPoints, summariesFor } from '../_shared/challenges.ts';
import type { TransactionSql } from '../_shared/deps.ts';
import { safeErrorCategory } from '../_shared/error_log.ts';
import { targetNotices, type PushOut } from '../_shared/push.ts';

/** The challenge steps of a sync (D78, D79); passed in so a test can make them fail. */
export type ChallengeSteps = {
  recount: typeof recountPoints;
  notices: typeof targetNotices;
  summaries: typeof summariesFor;
};
export const CHALLENGE_STEPS: ChallengeSteps = {
  recount: recountPoints,
  notices: targetNotices,
  summaries: summariesFor,
};

/**
 * Runs a challenge step in a savepoint: if it fails, only its own writes are undone and the sync
 * goes on without it, so accepted results, the streak and daily totals are never lost to a
 * challenge error (R29, D78). Only the error code is logged, never SQL values or user data.
 */
export async function optionalStep<T>(
  tx: TransactionSql,
  step: 'recount' | 'notices' | 'summaries',
  run: (sp: TransactionSql) => Promise<T>,
): Promise<T | undefined> {
  try {
    return (await tx.savepoint((sp) => run(sp))) as T;
  } catch (e) {
    console.error('sync challenge step failed', step, safeErrorCategory(e));
    return undefined;
  }
}

/**
 * Step 4b: recounts challenge points while a joined challenge still counts, and prepares the
 * single target-reached push notice for any challenge this sync moved to `completed` (R39, R40, D78).
 */
export async function recountAndNotices(
  tx: TransactionSql,
  steps: ChallengeSteps,
  userId: string,
  now: string,
): Promise<PushOut[]> {
  const reached = await optionalStep(tx, 'recount', (sp) => steps.recount(sp, userId, now));
  if (!reached || reached.length === 0) return [];
  return (await optionalStep(tx, 'notices', (sp) => steps.notices(sp, reached))) ?? [];
}
