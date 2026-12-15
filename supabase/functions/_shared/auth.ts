import { createClient } from './deps.ts';

/* Who is calling: the user ID comes only from a verified token (docs/architecture.md). */

/** The signed-in user's ID, or null for a missing, invalid, expired or anonymous token. */
export type Authenticate = (req: Request) => Promise<string | null>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function supabaseAuthenticator(url: string, publishableKey: string): Authenticate {
  const client = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return async (req) => {
    const match = /^Bearer\s+(\S+)$/.exec(req.headers.get('Authorization') ?? '');
    if (!match?.[1]) return null;
    try {
      // Verifies the signature (and expiry) against the project's keys.
      const { data, error } = await client.auth.getClaims(match[1]);
      if (error || !data) return null;
      const { sub, role, is_anonymous } = data.claims;
      // Anonymous sign-ins (off today) also carry role "authenticated": refuse them too.
      if (role !== 'authenticated' || is_anonymous === true) return null;
      return typeof sub === 'string' && UUID.test(sub) ? sub.toLowerCase() : null;
    } catch {
      return null;
    }
  };
}
