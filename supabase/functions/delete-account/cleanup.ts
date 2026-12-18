import { lockChallenges, lockSocialUser } from '../_shared/challenge_store.ts';
import type { Sql } from '../_shared/deps.ts';

/**
 * Deletes the user's challenge memberships in the same lock order as `leave` and `cancel`
 * (user lock -> challenges by ID -> member rows) before auth deletion cascades, avoiding a
 * deadlock with concurrent `leave` / `cancel` calls.
 */
export function clearChallengeMembers(sql: Sql): (userId: string) => Promise<void> {
  return async (userId: string) => {
    await sql.begin(async (tx) => {
      await lockSocialUser(tx, userId);
      const rows = await tx<{ id: string }[]>`
        select distinct challenge_id as id
          from public.challenge_members
         where user_id = ${userId}
         order by challenge_id`;
      if (rows.length === 0) return;
      await lockChallenges(
        tx,
        rows.map((r) => r.id),
      );
      await tx`
        delete from public.challenge_members
         where user_id = ${userId}`;
    });
  };
}
