import { database } from '../_shared/db.ts';
import { errorResponse } from '../_shared/http.ts';
import { handleNotice } from '../_shared/support/handlers.ts';
import { appleFromEnv } from '../_shared/support/live.ts';

// The apple store's notices (D92): wiring only. No Supabase sign-in: the notice proves itself
// (docs/runbooks/support-setup.md). Without the store's secrets it answers "not available".
const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const side = appleFromEnv((name) => Deno.env.get(name));

Deno.serve((req) =>
  dbUrl
    ? handleNotice(req, { now: () => new Date(), sql: database(dbUrl), side })
    : errorResponse(500, 'not_configured', 'Try again later.'),
);
