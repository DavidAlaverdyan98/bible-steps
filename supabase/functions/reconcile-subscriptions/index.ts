import { reconcile, handleReconcile } from '../_shared/billing/reconcile.ts';
import { simulationAllowed, SimulatedStore } from '../_shared/billing/simulated_store.ts';
import { database } from '../_shared/db.ts';
import { storesFromEnv } from '../_shared/support/live.ts';

// Server scheduler only, hourly (D108). The caller cannot choose a purchase or supply dates.
const env = (name: string) => Deno.env.get(name);
const sides = storesFromEnv(env, fetch, Date.now);
Deno.serve((req) => {
  const sql = database(env('SUPABASE_DB_URL') ?? '');
  const now = () => new Date();
  return handleReconcile(req, env('BILLING_RECONCILE_SECRET'), () =>
    reconcile({
      sql,
      now,
      stores: { google: sides.google?.store ?? null, apple: sides.apple?.store ?? null },
      simulated: simulationAllowed(env)
        ? { google: new SimulatedStore('google', sql, now), apple: new SimulatedStore('apple', sql, now) }
        : null,
    }),
  );
});
