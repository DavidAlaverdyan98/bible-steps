import type { TransactionSql } from './deps.ts';

/* Queries for cancelling challenge invitations after blocks or unfriends (D78). */

type Tx = TransactionSql;

/** D78: deletes one person's invitation to each of these challenges. */
export async function deleteInvitation(tx: Tx, challengeId: string, userId: string) {
  await tx`
    delete from public.challenge_members
     where challenge_id = ${challengeId} and user_id = ${userId} and status = 'invited'`;
}

/** D78: pending invitations of one of the pair to a challenge the other is in (joined or invited). */
export async function invitationsSharedWith(
  tx: Tx,
  a: string,
  b: string,
): Promise<{ challengeId: string; userId: string }[]> {
  const rows = await tx<{ challenge_id: string; user_id: string }[]>`
    select m1.challenge_id, m1.user_id
      from public.challenge_members m1
      join public.challenge_members m2 on m2.challenge_id = m1.challenge_id
     where m1.status = 'invited'
       and m2.status in ('joined', 'invited')
       and ((m1.user_id = ${a} and m2.user_id = ${b}) or (m1.user_id = ${b} and m2.user_id = ${a}))`;
  return rows.map((r) => ({ challengeId: r.challenge_id, userId: r.user_id }));
}

/** D78: pending invitations sent by one of the pair (the creator) to the other. */
export async function invitationsBetween(
  tx: Tx,
  a: string,
  b: string,
): Promise<{ challengeId: string; userId: string }[]> {
  const rows = await tx<{ challenge_id: string; user_id: string }[]>`
    select m.challenge_id, m.user_id
      from public.challenge_members m
      join public.challenges c on c.id = m.challenge_id
     where m.status = 'invited'
       and ((c.created_by = ${a} and m.user_id = ${b}) or (c.created_by = ${b} and m.user_id = ${a}))`;
  return rows.map((r) => ({ challengeId: r.challenge_id, userId: r.user_id }));
}
