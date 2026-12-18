import type { TransactionSql } from './deps.ts';

/** The social advisory lock (namespace 1, separate from sync's namespace 0), per user. The friends
    and challenges functions take this same lock, so their writes about one person never interleave. */
export async function lockSocialUser(tx: TransactionSql, userId: string): Promise<void> {
  await tx`select pg_advisory_xact_lock(hashtextextended(${userId.toLowerCase()}::uuid::text, 1))`;
}

/** Deadlock-free multi-user social lock: locks distinct lowercase UUIDs in ascending order. */
export async function lockSocialUsers(
  tx: TransactionSql,
  userIds: readonly string[],
): Promise<void> {
  const ordered = [...new Set(userIds.map((id) => id.toLowerCase()))].sort();
  for (const id of ordered) await lockSocialUser(tx, id);
}

/** Deadlock-free canonical pair lock: always locks the smaller lowercase UUID first. */
export async function lockSocialPair(
  tx: TransactionSql,
  userA: string,
  userB: string,
): Promise<void> {
  await lockSocialUsers(tx, [userA, userB]);
}
