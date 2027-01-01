import type { TransactionSql } from '../deps.ts';
import type {
  PurchaseKind,
  PurchaseStatus,
  StorePurchase,
  SupportStore,
} from '../domain/supportPurchase.ts';

/* D92: the support tables (supabase/migrations/20261224120000_support_purchases.sql). The server
   connection bypasses RLS, so every statement names the user or the store's purchase ID.
   Purchase and order IDs are passed as parameters only and never logged. */

export type SavedPurchase = {
  id: number;
  userId: string;
  productId: string;
  paidUntil: string | null;
  status: PurchaseStatus;
};

const iso = (v: Date | string | null): string | null =>
  v === null ? null : v instanceof Date ? v.toISOString() : new Date(v).toISOString();

export async function findPurchase(
  tx: TransactionSql,
  store: SupportStore,
  storePurchaseId: string,
): Promise<SavedPurchase | null> {
  const [row] = await tx<
    { id: string; user_id: string; product_id: string; paid_until: Date | null; status: PurchaseStatus }[]
  >`
    select id, user_id, product_id, paid_until, status from public.support_purchases
     where store = ${store} and store_purchase_id = ${storePurchaseId}`;
  return row
    ? {
        id: Number(row.id),
        userId: row.user_id,
        productId: row.product_id,
        paidUntil: iso(row.paid_until),
        status: row.status,
      }
    : null;
}

export async function accountExists(tx: TransactionSql, userId: string): Promise<boolean> {
  const [row] = await tx<{ found: boolean }[]>`
    select exists (select 1 from auth.users where id = ${userId}) as found`;
  return row?.found === true;
}

/** One writer per user for lamps: the same lock the support_lamps trigger takes. */
export async function lockSupportUser(tx: TransactionSql, userId: string): Promise<void> {
  await tx`select pg_advisory_xact_lock(hashtextextended(${'support_lamps:' + userId}, 0))`;
}

/** Saves the store's current answer. The owner never changes once saved. Returns the saved status
    (the database keeps a replaced plan replaced). */
export async function savePurchase(
  tx: TransactionSql,
  userId: string,
  p: StorePurchase,
  replacesId: number | null,
): Promise<{ id: number; status: PurchaseStatus }> {
  const [row] = await tx<{ id: string; status: PurchaseStatus }[]>`
    insert into public.support_purchases (user_id, store, is_test, kind, product_id, plan_id, status,
      paid_until, store_purchase_id, order_id, replaces_id)
    values (${userId}, ${p.store}, ${p.isTest}, ${p.kind}, ${p.productId}, ${p.planId},
      ${p.status}, ${p.paidUntil}, ${p.storePurchaseId}, ${p.orderId}, ${replacesId})
    on conflict (store, store_purchase_id) do update set
      is_test = excluded.is_test,
      product_id = excluded.product_id,
      plan_id = excluded.plan_id,
      status = excluded.status,
      paid_until = excluded.paid_until,
      order_id = coalesce(excluded.order_id, support_purchases.order_id),
      replaces_id = coalesce(support_purchases.replaces_id, excluded.replaces_id)
    returning id, status`;
  if (!row) throw new Error('support_purchase_not_saved');
  return { id: Number(row.id), status: row.status };
}

export async function lampState(
  tx: TransactionSql,
  userId: string,
): Promise<{ lastEnd: string | null; collected: string[] }> {
  const rows = await tx<{ lamp_id: string | null; period_end: Date }[]>`
    select lamp_id, period_end from public.support_lamps where user_id = ${userId}`;
  let last: number | null = null;
  for (const r of rows) last = Math.max(last ?? 0, r.period_end.getTime());
  return {
    lastEnd: last === null ? null : new Date(last).toISOString(),
    collected: rows.flatMap((r) => (r.lamp_id === null ? [] : [r.lamp_id])),
  };
}

export async function saveLamp(
  tx: TransactionSql,
  userId: string,
  purchaseId: number,
  lampId: string | null,
  period: { start: string; end: string },
): Promise<void> {
  await tx`
    insert into public.support_lamps (user_id, purchase_id, lamp_id, period_start, period_end)
    values (${userId}, ${purchaseId}, ${lampId}, ${period.start}, ${period.end})`;
}

/** D92: whether this user's TEST purchases count: the project setting, or a review account. */
export async function testsCount(tx: TransactionSql, userId: string): Promise<boolean> {
  const [row] = await tx<{ on: boolean }[]>`
    select admin.support_counts_test_purchases_for(${userId}::uuid) as on`;
  return row?.on === true;
}

export type MonthlyRow = {
  store: SupportStore;
  kind: PurchaseKind;
  status: PurchaseStatus;
  paidUntil: string | null;
  isTest: boolean;
  replaced: boolean;
};

/** The user's monthly plans, with whether a newer plan replaced each one. */
export async function monthlyPlans(tx: TransactionSql, userId: string): Promise<MonthlyRow[]> {
  const rows = await tx<
    { store: SupportStore; status: PurchaseStatus; paid_until: Date | null; is_test: boolean; replaced: boolean }[]
  >`
    select p.store, p.status, p.paid_until, p.is_test,
           exists (select 1 from public.support_purchases n where n.replaces_id = p.id) as replaced
      from public.support_purchases p
     where p.user_id = ${userId} and p.kind = 'monthly'`;
  return rows.map((r) => ({
    store: r.store,
    kind: 'monthly',
    status: r.status,
    paidUntil: iso(r.paid_until),
    isTest: r.is_test,
    replaced: r.replaced,
  }));
}

export type SupportSummary = {
  isSupporter: boolean;
  store: SupportStore | null;
  planId: string | null;
  isCancelled: boolean;
  paidUntil: string | null;
  lamps: string[];
  /** D92: the user's own "Show my badge to others". */
  badgeVisible: boolean;
};

/** The same answer the app reads with get_support_status(), for this user (one definition). */
export async function supportSummary(tx: TransactionSql, userId: string): Promise<SupportSummary> {
  await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: 'authenticated' })}, true)`;
  const [row] = await tx<
    {
      is_supporter: boolean;
      store: SupportStore | null;
      plan_id: string | null;
      is_cancelled: boolean;
      paid_until: Date | null;
      lamps: string[];
      badge_visible: boolean;
    }[]
  >`select * from public.get_support_status()`;
  await tx`select set_config('request.jwt.claims', '', true)`;
  return {
    isSupporter: row?.is_supporter ?? false,
    store: row?.store ?? null,
    planId: row?.plan_id ?? null,
    isCancelled: row?.is_cancelled ?? false,
    paidUntil: iso(row?.paid_until ?? null),
    lamps: row?.lamps ?? [],
    badgeVisible: row?.badge_visible ?? false,
  };
}
