import type { TransactionSql } from '../deps.ts';
import { err, ok, type Result } from '../domain/result.ts';
import {
  claimOwner,
  countsAsSupport,
  decideLamp,
  normaliseAccountId,
  paidPeriod,
  type ClaimError,
  type PurchaseStatus,
  type StorePurchase,
  type SupportStore,
} from '../domain/supportPurchase.ts';
import * as db from './support_store.ts';

/* D92: what the server does with a store's answer, the same for both stores and for the app's
   request (verify-support) and store notices. The store has already been asked; here we decide the
   owner, save the state, and give at most one lamp per paid period. One transaction. */

export type Applied = {
  ownerId: string;
  purchaseId: number;
  status: PurchaseStatus;
  /** A lamp given now (null: a paid month with no lamp left), or undefined when none was due. */
  lamp?: string | null;
};

export async function applyPurchase(
  tx: TransactionSql,
  p: StorePurchase,
  caller: string | null,
  now: string,
): Promise<Result<Applied, ClaimError>> {
  const saved = await db.findPurchase(tx, p.store, p.storePurchaseId);
  const accountId = normaliseAccountId(p.accountId);
  const exists = accountId === null ? false : await db.accountExists(tx, accountId);
  const owner = claimOwner({ caller, savedOwner: saved?.userId ?? null, accountId, accountExists: exists });
  if (!owner.ok) return owner;
  const ownerId = owner.value;

  // A Google plan change: link the new purchase to the one it replaces, of the same user only.
  let replacesId: number | null = null;
  if (p.replacesStorePurchaseId !== null) {
    const old = await db.findPurchase(tx, p.store, p.replacesStorePurchaseId);
    if (old && old.userId !== ownerId) return err('other_user');
    replacesId = old?.id ?? null;
  }

  await db.lockSupportUser(tx, ownerId);
  const row = await db.savePurchase(tx, ownerId, p, replacesId);
  const applied: Applied = { ownerId, purchaseId: row.id, status: row.status };
  if (p.kind !== 'monthly') return ok(applied);

  const lamps = await db.lampState(tx, ownerId);
  const decision = decideLamp({
    status: row.status,
    isTest: p.isTest,
    testsCount: await db.testsCount(tx, ownerId),
    period: paidPeriod(p, saved?.paidUntil ?? null),
    lastLampEnd: lamps.lastEnd,
    collected: lamps.collected,
    now,
  });
  if (decision.give) {
    const period = paidPeriod(p, saved?.paidUntil ?? null);
    if (period) {
      await db.saveLamp(tx, ownerId, row.id, decision.lampId, period);
      // Recorded so David notices (docs/runbooks/support-setup.md); no IDs in the log.
      if (decision.lampId === null) console.warn('support: a paid month found no lamp left');
      applied.lamp = decision.lampId;
    }
  }
  return ok(applied);
}

/** D92: the stores other than `store` through which this user already supports (to avoid paying twice). */
export async function otherStoresSupporting(
  tx: TransactionSql,
  userId: string,
  store: SupportStore,
  now: string,
): Promise<SupportStore[]> {
  const testsCount = await db.testsCount(tx, userId);
  const plans = await db.monthlyPlans(tx, userId);
  const stores = plans
    .filter((p) => p.store !== store && !p.replaced && countsAsSupport(p, now, testsCount))
    .map((p) => p.store);
  return [...new Set(stores)];
}
