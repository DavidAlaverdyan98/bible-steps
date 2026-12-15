import type { TransactionSql } from './deps.ts';

/** The social advisory lock (namespace 1, separate from sync's namespace 0), per user. The friends
    and challenges functions take this same lock, so their writes about one person never interleave. */
export async function lockSocialUser(tx: TransactionSql, userId: string): Promise<void> {
  await tx`select pg_advisory_xact_lock(hashtextextended(${userId}::uuid::text, 1))`;
}
