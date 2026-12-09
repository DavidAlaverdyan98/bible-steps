import { supabaseAuthenticator } from '../_shared/auth.ts';
import { database } from '../_shared/db.ts';
import { errorResponse } from '../_shared/http.ts';
import { handleSync } from './handler.ts';

// The sync function: wiring only. Supabase provides these variables to every function.
const url = Deno.env.get('SUPABASE_URL');
const publishableKey = Deno.env.get('SUPABASE_ANON_KEY');
const dbUrl = Deno.env.get('SUPABASE_DB_URL');

const deps =
  url && publishableKey && dbUrl
    ? {
        now: () => new Date(),
        authenticate: supabaseAuthenticator(url, publishableKey),
        sql: database(dbUrl),
      }
    : null;

Deno.serve((req) =>
  deps ? handleSync(req, deps) : errorResponse(500, 'not_configured', 'Try again later.'),
);
