import { handleReconcile, reconcile } from '../_shared/billing/reconcile.ts';
import { database } from '../_shared/db.ts';
import { storesFromEnv } from '../_shared/support/live.ts';

// Server scheduler only. The caller cannot choose a purchase or supply dates.
const env = (name: string) => Deno.env.get(name);
const sides = storesFromEnv(env, fetch, Date.now);
Deno.serve((req) =>
  handleReconcile(req, env('BILLING_RECONCILE_SECRET'), () =>
    reconcile({
      sql: database(env('SUPABASE_DB_URL') ?? ''),
      now: () => new Date(),
      stores: { google: sides.google?.store ?? null, apple: sides.apple?.store ?? null },
    }),
  ),
);
