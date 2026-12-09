import { createClient } from '../_shared/deps.ts';
import type { DeleteUser } from './handler.ts';

/** Deletes users with the project's secret key, which only exists inside the function. */
export function adminDeleteUser(url: string, secretKey: string): DeleteUser {
  const admin = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return async (userId) => {
    try {
      const { error } = await admin.auth.admin.deleteUser(userId);
      return error === null;
    } catch {
      return false;
    }
  };
}
