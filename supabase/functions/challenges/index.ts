import { supabaseAuthenticator } from '../_shared/auth.ts';
import { database } from '../_shared/db.ts';
import { handleAuthenticated } from '../_shared/endpoint.ts';
import { errorResponse } from '../_shared/http.ts';
import { expoPushSender, pushDeliverer } from '../_shared/push.ts';
import { runChallenges } from './run.ts';
import { ChallengesSchema } from './schema.ts';

// The challenges function: wiring only. Supabase provides these variables to every function.
const url = Deno.env.get('SUPABASE_URL');
const publishableKey = Deno.env.get('SUPABASE_ANON_KEY');
const dbUrl = Deno.env.get('SUPABASE_DB_URL');
// Optional: only when enhanced push security is on for the Expo project (a Supabase secret, D79).
const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN') || undefined;

const sql = dbUrl ? database(dbUrl) : null;
const deps =
  url && publishableKey && sql
    ? {
        now: () => new Date(),
        authenticate: supabaseAuthenticator(url, publishableKey),
        sql,
        deliver: pushDeliverer(sql, expoPushSender(fetch, expoAccessToken), () => new Date()),
      }
    : null;

Deno.serve((req) =>
  deps
    ? handleAuthenticated(req, deps, ChallengesSchema, runChallenges)
    : errorResponse(500, 'not_configured', 'Try again later.'),
);
