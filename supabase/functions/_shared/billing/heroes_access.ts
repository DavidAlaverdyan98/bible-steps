import type { TransactionSql } from '../deps.ts';
import { heroesOfflineUntil } from '../domain/heroAccess.ts';
import { HEROES_GOOGLE_ID, heroesAccessUntil, type HeroesPlan } from '../domain/heroesBilling.ts';
import type { PurchaseStatus, SupportStore } from '../domain/supportPurchase.ts';
import type { Proof } from '../support/types.ts';
import { isSimulated } from './simulated_store.ts';

/* D108, H5: who may use a Heroes purchase. A purchase and the Play tokens that replaced each
   other form one chain; a chain belongs to one account or to nobody. Nothing here says who owns
   a chain to anyone but that owner. */

export type HeroesRow = {
  id: string;
  user_id: string | null;
  store: SupportStore;
  is_test: boolean;
  purchase_id: string;
  plan: HeroesPlan | null;
  next_plan: HeroesPlan | null;
  status: PurchaseStatus;
  renews: boolean;
  paid_until: Date | null;
  grace_until: Date | null;
  checked_at: Date;
  replaced_by: string | null;
  next_check_at: Date | null;
};

/** What the phone is told. `mine`: the chain belongs to the account that asked. */
export type HeroesView = {
  status: PurchaseStatus;
  plan: HeroesPlan;
  nextPlan: HeroesPlan | null;
  store: SupportStore;
  isTest: boolean;
  simulated: boolean;
  renews: boolean;
  paidUntil: string | null;
  graceUntil: string | null;
  accessUntil: string | null;
  offlineUntil: string | null;
  verifiedAt: string;
  mine: boolean;
};

const COLUMNS = 'id, user_id, store, is_test, purchase_id, plan, next_plan, status, renews, paid_until, grace_until, checked_at, replaced_by, next_check_at';

/** Every row linked to `id` by replacements, in either direction, locked in id order. */
export async function lockChainOf(tx: TransactionSql, id: string): Promise<HeroesRow[]> {
  const ids = await tx<{ id: string }[]>`
    with recursive chain(id) as (
      select ${id}::bigint
      union
      select s.id from chain c
      join admin.heroes_subscriptions t on t.id = c.id
      join admin.heroes_subscriptions s on s.replaced_by = c.id or s.id = t.replaced_by
    )
    select id from chain`;
  return await tx<HeroesRow[]>`
    select ${tx.unsafe(COLUMNS)} from admin.heroes_subscriptions
    where id = any(${ids.map((r) => r.id)}::bigint[]) order by id for update`;
}

/** The chain's current purchase: the one nothing replaced. */
export function headOf(chain: HeroesRow[]): HeroesRow | null {
  return chain.find((r) => r.replaced_by === null) ?? null;
}

/** H4: a replaced Play token that the store has not confirmed yet blocks guests and claims. */
export function predecessorPending(chain: HeroesRow[]): boolean {
  return chain.some((r) => r.status === 'replaced' && r.next_check_at !== null);
}

export async function findRow(
  tx: TransactionSql,
  store: SupportStore,
  purchaseId: string,
  isTest?: boolean,
): Promise<HeroesRow | null> {
  const rows = await tx<HeroesRow[]>`
    select ${tx.unsafe(COLUMNS)} from admin.heroes_subscriptions
    where store = ${store} and purchase_id = ${purchaseId}
      and (${isTest ?? null}::boolean is null or is_test = ${isTest ?? null})
    order by is_test limit 1`;
  return rows[0] ?? null;
}

export type ClaimResult = 'claimed' | 'other_account';

/**
 * D108: gives an unclaimed chain to `userId`, all rows at once. Repeating it is safe. A chain
 * claimed by anyone else stays theirs; the caller learns only that it can't be used here.
 */
export async function claimChain(
  tx: TransactionSql,
  chain: HeroesRow[],
  userId: string,
): Promise<ClaimResult> {
  if (chain.some((r) => r.user_id !== null && r.user_id !== userId)) return 'other_account';
  await tx`update admin.heroes_subscriptions set user_id = ${userId}
    where id = any(${chain.map((r) => r.id)}::bigint[]) and user_id is null`;
  for (const r of chain) r.user_id = userId;
  return 'claimed';
}

export function viewOf(row: HeroesRow, caller: string | null, now: string): HeroesView | null {
  if (!row.plan) return null;
  const state = {
    status: row.status,
    paidUntil: row.paid_until?.toISOString() ?? null,
    graceUntil: row.grace_until?.toISOString() ?? null,
  };
  const accessUntil = heroesAccessUntil(state, now);
  return {
    ...state,
    plan: row.plan,
    nextPlan: row.next_plan,
    store: row.store,
    isTest: row.is_test,
    simulated: isSimulated(row.purchase_id),
    renews: row.renews,
    accessUntil,
    offlineUntil: heroesOfflineUntil(accessUntil, now),
    verifiedAt: now,
    mine: caller !== null && row.user_id === caller,
  };
}

/** How the server asks the store about a saved purchase again (reconcile, stale access). */
export function proofForRow(row: Pick<HeroesRow, 'store' | 'purchase_id' | 'is_test'>): Proof {
  if (isSimulated(row.purchase_id))
    return { store: 'simulated', platform: row.store, token: row.purchase_id };
  return row.store === 'apple'
    ? {
        store: 'apple',
        transactionId: row.purchase_id,
        environment: row.is_test ? 'Sandbox' : 'Production',
      }
    : { store: 'google', productId: HEROES_GOOGLE_ID, purchaseToken: row.purchase_id, checkVoided: true };
}

/** The account's current purchases (chain heads), best access first. */
export async function accountHeads(tx: TransactionSql, userId: string): Promise<HeroesRow[]> {
  return await tx<HeroesRow[]>`
    select ${tx.unsafe(COLUMNS)} from admin.heroes_subscriptions
    where user_id = ${userId} and replaced_by is null and plan is not null
    order by greatest(paid_until, grace_until) desc nulls last, id desc`;
}
