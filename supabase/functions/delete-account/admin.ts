import { createClient } from '../_shared/deps.ts';
import type { DeleteUser } from './handler.ts';

/**
 * Deletes users with the project's secret key, which only exists inside the function. Deleting a
 * user who is already gone counts as done, so a retry after a lost reply succeeds.
 */
export function adminDeleteUser(url: string, secretKey: string): DeleteUser {
  const admin = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return async (userId) => {
    try {
      const { error } = await admin.auth.admin.deleteUser(userId);
      // Already gone (a retry after a lost reply): that is what was asked for.
      return error === null || error.status === 404 || error.code === 'user_not_found';
    } catch {
      return false;
    }
  };
}
