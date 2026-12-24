import { supabaseAuthenticator } from '../_shared/auth.ts';
import { database } from '../_shared/db.ts';
import { errorResponse } from '../_shared/http.ts';
import { handleVerifySupport } from '../_shared/support/handlers.ts';
import { storesFromEnv } from '../_shared/support/live.ts';

// The verify-support function (D92): wiring only. Each store needs its own secrets
// (docs/runbooks/support-setup.md, section 5); without them it answers "not available".
const url = Deno.env.get('SUPABASE_URL');
const publishableKey = Deno.env.get('SUPABASE_ANON_KEY');
const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const stores = storesFromEnv((name) => Deno.env.get(name), fetch, Date.now);

const deps =
  url && publishableKey && dbUrl
    ? {
        now: () => new Date(),
        authenticate: supabaseAuthenticator(url, publishableKey),
        sql: database(dbUrl),
        stores: { google: stores.google?.store ?? null, apple: stores.apple?.store ?? null },
      }
    : null;

Deno.serve((req) =>
  deps ? handleVerifySupport(req, deps) : errorResponse(500, 'not_configured', 'Try again later.'),
);
