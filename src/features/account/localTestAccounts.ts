import type { ContentChannel, SupabaseEnv } from '@/config/parseEnv';

/* Dev-only local test accounts for three-account testing against the local Docker Supabase stack
   (D81). Metro swaps this file for localTestAccounts.empty.ts on preview and production channels
   (scripts/metro-dev-content.js), and check:release-bundle fails if either marker below appears
   in any exported release bundle. */

export type LocalTestAccountId = 'a' | 'b' | 'c';
export type LocalTestAccount = { id: LocalTestAccountId; label: 'A' | 'B' | 'C' };
export type LocalCredentials = { email: string; password: string };

const LOCAL_TEST_PASSWORD = 'bible-steps-local-dev-pass-1';

export const LOCAL_TEST_ACCOUNTS: readonly LocalTestAccount[] = [
  { id: 'a', label: 'A' },
  { id: 'b', label: 'B' },
  { id: 'c', label: 'C' },
];

/**
 * D81: true ONLY when running in a dev build (__DEV__), on the development channel, pointed at a
 * local http:// Supabase stack (never an https:// cloud Supabase project).
 */
export function localTestSignInEnabled(
  isDev: boolean,
  channel: ContentChannel,
  supabase: SupabaseEnv | undefined,
): boolean {
  return (
    isDev &&
    channel === 'development' &&
    supabase !== undefined &&
    supabase.url.startsWith('http://') &&
    LOCAL_TEST_ACCOUNTS.length > 0
  );
}

export function localTestCredentials(id: LocalTestAccountId): LocalCredentials | null {
  const match = LOCAL_TEST_ACCOUNTS.find((a) => a.id === id);
  if (!match) return null;
  return { email: `test-${match.id}@local.test`, password: LOCAL_TEST_PASSWORD };
}
