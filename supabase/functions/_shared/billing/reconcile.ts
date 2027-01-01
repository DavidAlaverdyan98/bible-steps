import { timingSafeEqual } from 'node:crypto';
import type { Sql, TransactionSql } from '../deps.ts';
import { heroesRetentionCutoff } from '../domain/heroAccess.ts';
import type { SupportStore } from '../domain/supportPurchase.ts';
import { errorResponse, json } from '../http.ts';
import type { PurchaseStore } from '../support/types.ts';
import { proofForRow } from './heroes_access.ts';
import { saveHeroes } from './heroes_store.ts';
import { isSimulated } from './simulated_store.ts';

type Due = { store: SupportStore; purchase_id: string; is_test: boolean };
type Deps = {
  sql: Sql;
  now: () => Date;
  stores: Record<SupportStore, PurchaseStore | null>;
  /** The simulated store where it is allowed (D106); null on production. */
  simulated?: Record<SupportStore, PurchaseStore | null> | null;
};

/**
 * D108 (David, Jan 2, 2027): purchase records that belong to no account are deleted 12 months
 * after their access ended. A row that a kept row's `replaced_by` still points at is kept too,
 * so the foreign key never makes the deletion fail. Periods and events go with their purchase.
 */
export async function deleteOldUnclaimed(tx: TransactionSql, now: string): Promise<number> {
  const rows = await tx`
    with recursive old as (
      select id from admin.heroes_subscriptions
      where user_id is null
        and coalesce(greatest(paid_until, grace_until), checked_at) < ${heroesRetentionCutoff(now)}
        and checked_at < ${heroesRetentionCutoff(now)}
    ),
    blocked(id) as (
      select r.replaced_by from admin.heroes_subscriptions r
      where r.replaced_by is not null and r.id not in (select id from old)
      union
      select r.replaced_by from admin.heroes_subscriptions r join blocked b on r.id = b.id
      where r.replaced_by is not null
    )
    delete from admin.heroes_subscriptions
    where id in (select id from old) and id not in (select id from blocked)
    returning id`;
  return rows.length;
}

/** D108: lease a small batch. A crash, network failure or failed acknowledgment is retryable. */
export async function reconcile({ sql, now, stores, simulated = null }: Deps) {
  const at = now().toISOString();
  await sql.begin(async (tx) => {
    await tx`delete from admin.billing_events where received_at < ${at}::timestamptz - interval '7 days'`;
    await tx`delete from admin.heroes_rate_limits where window_start < ${at}::timestamptz - interval '24 hours'`;
    await deleteOldUnclaimed(tx, at);
  });
  // The scheduler runs hourly (David, Jan 2, 2027): a leased row is retried at the next run.
  const rows = await sql<Due[]>`
    with due as (
      select id from admin.heroes_subscriptions
      where next_check_at <= ${at}
      order by next_check_at limit 10 for update skip locked
    )
    update admin.heroes_subscriptions s set next_check_at=${at}::timestamptz + interval '1 hour'
    from due where s.id=due.id returning s.store, s.purchase_id, s.is_test`;
  const results = await Promise.all(
    rows.map(async (row) => {
      const store = isSimulated(row.purchase_id) ? (simulated?.[row.store] ?? null) : stores[row.store];
      if (!store) return false;
      const checked = now().toISOString();
      try {
        const found = await store.lookup(proofForRow(row));
        if (!found.ok) return false;
        const p = found.value;
        if (
          p.kind !== 'heroes' ||
          p.store !== row.store ||
          p.storePurchaseId !== row.purchase_id ||
          p.isTest !== row.is_test
        )
          return false;
        const confirm = await sql.begin((tx) => saveHeroes(tx, p, checked));
        if (confirm) await store.confirm(p);
        return true;
      } catch {
        // Never log store errors, tokens or request URLs.
        return false;
      }
    }),
  );
  return { attempted: rows.length, failed: results.filter((ok) => !ok).length };
}

export async function handleReconcile(
  req: Request,
  secret: string | undefined,
  run: () => ReturnType<typeof reconcile>,
) {
  if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');
  const supplied = new TextEncoder().encode(req.headers.get('x-billing-secret') ?? '');
  const expected = new TextEncoder().encode(secret);
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return errorResponse(401, 'unauthorized', 'Unauthorized.');
  }
  try {
    const result = await run();
    return json(result.failed ? 503 : 200, result);
  } catch {
    return errorResponse(503, 'unavailable', 'Try again.');
  }
}
