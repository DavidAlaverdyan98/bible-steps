import type { TransactionSql } from '../_shared/deps.ts';
import type { ReviewItem } from '../_shared/domain/review.ts';
import * as store from '../_shared/store.ts';
import type { ReviewOut } from './schema.ts';

const sameItem = (a: ReviewItem, b: ReviewItem) =>
  a.level === b.level &&
  a.dueDate === b.dueDate &&
  a.courseId === b.courseId &&
  a.lessonId === b.lessonId;

/**
 * Writes what changed in the queue, each change with the next number, and answers the phone (D64):
 * the whole queue without a cursor (or with one the server never gave), else only the changes
 * after it.
 */
export async function saveReview(
  tx: TransactionSql,
  userId: string,
  before: readonly ReviewItem[],
  after: readonly ReviewItem[],
  removed: ReadonlySet<string>,
  now: string,
  cursor: number | undefined,
): Promise<ReviewOut> {
  const old = new Map(before.map((i) => [i.exerciseId, i]));
  let rev = await store.readReviewRev(tx, userId);
  for (const item of after) {
    const was = old.get(item.exerciseId);
    if (was && sameItem(was, item)) continue;
    rev += 1;
    await store.saveReviewItem(tx, userId, item, rev, now);
  }
  for (const exerciseId of removed) {
    // Only rows that exist: an item added and removed in this same sync was never written.
    if (!old.has(exerciseId)) continue;
    rev += 1;
    await store.deleteReviewItem(tx, userId, exerciseId, rev);
  }
  if (cursor === undefined || cursor > rev) {
    return { cursor: rev, full: true, items: [...after], deleted: [] };
  }
  return { cursor: rev, full: false, ...(await store.readReviewChanges(tx, userId, cursor)) };
}
