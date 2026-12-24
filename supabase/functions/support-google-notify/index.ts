import { database } from '../_shared/db.ts';
import { errorResponse } from '../_shared/http.ts';
import { handleNotice } from '../_shared/support/handlers.ts';
import { googleFromEnv } from '../_shared/support/live.ts';

// The google store's notices (D92): wiring only. No Supabase sign-in: the notice proves itself
// (docs/runbooks/support-setup.md). Without the store's secrets it answers "not available".
const dbUrl = Deno.env.get('SUPABASE_DB_URL');
const side = googleFromEnv((name) => Deno.env.get(name), fetch, Date.now);

Deno.serve((req) =>
  dbUrl
    ? handleNotice(req, { now: () => new Date(), sql: database(dbUrl), side })
    : errorResponse(500, 'not_configured', 'Try again later.'),
);
