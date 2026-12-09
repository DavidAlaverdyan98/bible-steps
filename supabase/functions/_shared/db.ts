import { postgres, type Sql } from './deps.ts';

/* One small connection pool per function instance, never one per request (D55). The connection
   bypasses RLS: every statement must filter by the user ID from the verified token. */

let pool: Sql | null = null;

export function database(url: string): Sql {
  pool ??= postgres(url, {
    max: 3,
    // Supabase's transaction pooler doesn't support prepared statements.
    prepare: false,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  return pool;
}
