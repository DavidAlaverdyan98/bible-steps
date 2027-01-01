import { timingSafeEqual } from 'node:crypto';
import type { Sql } from '../deps.ts';
import { HEROES_GOOGLE_ID } from '../domain/heroesBilling.ts';
import type { SupportStore } from '../domain/supportPurchase.ts';
import { errorResponse, json } from '../http.ts';
import type { PurchaseStore } from '../support/types.ts';
import { saveHeroes } from './heroes_store.ts';

type Due = { store: SupportStore; purchase_id: string; is_test: boolean };
type Deps = {
  sql: Sql;
  now: () => Date;
  stores: Record<SupportStore, PurchaseStore | null>;
};

/** D108: lease a small batch. A crash, network failure or failed acknowledgment is retryable. */
export async function reconcile({ sql, now, stores }: Deps) {
  const at = now().toISOString();
  await sql`delete from admin.billing_events where received_at < ${at}::timestamptz - interval '7 days'`;
  const rows = await sql<Due[]>`
    with due as (
      select id from admin.heroes_subscriptions
      where next_check_at <= ${at}
      order by next_check_at limit 10 for update skip locked
    )
    update admin.heroes_subscriptions s set next_check_at=${at}::timestamptz + interval '5 minutes'
    from due where s.id=due.id returning s.store, s.purchase_id, s.is_test`;
  const results = await Promise.all(
    rows.map(async (row) => {
      const store = stores[row.store];
      if (!store) return false;
      const checked = now().toISOString();
      try {
        const found = await store.lookup(
          row.store === 'apple'
            ? {
                store: 'apple',
                transactionId: row.purchase_id,
                environment: row.is_test ? 'Sandbox' : 'Production',
              }
            : {
                store: 'google',
                productId: HEROES_GOOGLE_ID,
                purchaseToken: row.purchase_id,
                checkVoided: true,
              },
        );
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
