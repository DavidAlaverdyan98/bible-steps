import { supabaseAuthenticator } from '../_shared/auth.ts';
import { database } from '../_shared/db.ts';
import { errorResponse } from '../_shared/http.ts';
import { adminDeleteUser } from './admin.ts';
import { clearChallengeMembers } from './cleanup.ts';
import { handleDeleteAccount } from './handler.ts';

// The delete-account function: wiring only. Supabase provides these variables to every function.
const url = Deno.env.get('SUPABASE_URL');
const publishableKey = Deno.env.get('SUPABASE_ANON_KEY');
const secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const dbUrl = Deno.env.get('SUPABASE_DB_URL');

const deps =
  url && publishableKey && secretKey && dbUrl
    ? {
        authenticate: supabaseAuthenticator(url, publishableKey),
        clearChallenges: clearChallengeMembers(database(dbUrl)),
        deleteUser: adminDeleteUser(url, secretKey),
      }
    : null;

Deno.serve((req) =>
  deps ? handleDeleteAccount(req, deps) : errorResponse(500, 'not_configured', 'Try again later.'),
);
