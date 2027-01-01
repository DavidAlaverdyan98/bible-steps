import { supabaseAuthenticator } from '../auth.ts';
import { database } from '../db.ts';
import { storesFromEnv } from '../support/live.ts';
import type { HeroesDeps } from './heroes_handlers.ts';
import { rateSalt } from './rate_limit.ts';
import { simulationAllowed, SimulatedStore } from './simulated_store.ts';

/* D108: the Heroes functions' real dependencies, from the Edge Function secrets. Each store needs
   its own secrets (docs/runbooks/support-setup.md); the simulated store exists only on the local
   stack or where HEROES_TEST_PAYMENTS=on (never production, D106). */

export function heroesDepsFromEnv(env: (name: string) => string | undefined): HeroesDeps | null {
  const url = env('SUPABASE_URL');
  const publishableKey = env('SUPABASE_ANON_KEY');
  const dbUrl = env('SUPABASE_DB_URL');
  if (!url || !publishableKey || !dbUrl) return null;
  const sql = database(dbUrl);
  const now = () => new Date();
  const sides = storesFromEnv(env, fetch, Date.now);
  return {
    now,
    authenticate: supabaseAuthenticator(url, publishableKey),
    sql,
    stores: { google: sides.google?.store ?? null, apple: sides.apple?.store ?? null },
    simulated: simulationAllowed(env)
      ? { google: new SimulatedStore('google', sql, now), apple: new SimulatedStore('apple', sql, now) }
      : null,
    salt: rateSalt(env),
  };
}
