import type { ContentChannel, SupabaseEnv } from '@/config/parseEnv';

/* Empty twin bundled by Metro on preview and production channels (D81, scripts/metro-dev-content.js).
   Must contain no local test email domain or password. */

export type LocalTestAccountId = 'a' | 'b' | 'c';
export type LocalTestAccount = { id: LocalTestAccountId; label: 'A' | 'B' | 'C' };
export type LocalCredentials = { email: string; password: string };

export const LOCAL_TEST_ACCOUNTS: readonly LocalTestAccount[] = [];

export function localTestSignInEnabled(
  _isDev: boolean,
  _channel: ContentChannel,
  _supabase: SupabaseEnv | undefined,
): boolean {
  return false;
}

export function localTestCredentials(_id: LocalTestAccountId): LocalCredentials | null {
  return null;
}
