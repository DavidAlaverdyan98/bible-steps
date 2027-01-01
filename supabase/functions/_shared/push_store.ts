import type { TransactionSql } from './deps.ts';
import { DEFAULT_LANG, isLang, type Lang } from './domain/languages.ts';
import type { PushMember } from './domain/push.ts';

/* Every SQL query about push tokens and tickets (R40, D79). The direct connection bypasses RLS
   (D55), so each statement names its user. Tokens are never logged. */

type Tx = TransactionSql;

/** Saves this phone's token for the user; the same token under another account is removed, so a
 *  phone that changed accounts never gets the old account's notifications (D79). */
export async function savePushToken(
  tx: Tx,
  userId: string,
  token: string,
  platform: 'ios' | 'android',
  now: string,
): Promise<void> {
  // Two sign-ins racing with the same token run one after the other (advisory lock namespace 2: push tokens, after sync 0 and social 1).
  await tx`select pg_advisory_xact_lock(hashtextextended(${token}, 2))`;
  await tx`delete from public.push_tokens where token = ${token} and user_id <> ${userId}`;
  await tx`
    insert into public.push_tokens (user_id, token, platform, updated_at)
    values (${userId}, ${token}, ${platform}, ${now})
    on conflict (user_id, token) do update
      set platform = excluded.platform, updated_at = excluded.updated_at`;
}

/**
 * D79: this phone's token is forgotten for every account that holds it: at sign-out, and by the
 * next account on the phone when an offline sign-out couldn't do it.
 */
export async function deletePushToken(tx: Tx, token: string): Promise<void> {
  await tx`select pg_advisory_xact_lock(hashtextextended(${token}, 2))`;
  await tx`delete from public.push_tokens where token = ${token}`;
}

/** The members of one challenge, with their mute setting (R40). */
export async function readPushMembers(tx: Tx, challengeId: string): Promise<PushMember[]> {
  const rows = await tx<{ user_id: string; status: PushMember['status']; muted: boolean }[]>`
    select m.user_id, m.status, coalesce(p.challenge_push_muted, false) as muted
      from public.challenge_members m
      left join public.profiles p on p.user_id = m.user_id
     where m.challenge_id = ${challengeId}`;
  return rows.map((r) => ({ userId: r.user_id, status: r.status, muted: r.muted }));
}

export type PushTarget = { userId: string; token: string; language: Lang };

/** Every token of these users, with the language their notification is written in. */
export async function readPushTargets(tx: Tx, userIds: readonly string[]): Promise<PushTarget[]> {
  if (userIds.length === 0) return [];
  const rows = await tx<{ user_id: string; token: string; ui_language: string | null }[]>`
    select t.user_id, t.token, p.ui_language
      from public.push_tokens t
      join public.profiles p on p.user_id = t.user_id
     where t.user_id = any(${[...userIds]}::uuid[])
     order by t.user_id, t.token`;
  return rows.map((r) => ({
    userId: r.user_id,
    token: r.token,
    // D79, D99: the saved app language; none saved yet → the app's own fallback, English.
    language: isLang(r.ui_language) ? r.ui_language : DEFAULT_LANG,
  }));
}

export type TicketRow = { ticketId: string; userId: string; token: string };

export async function saveTickets(tx: Tx, tickets: readonly TicketRow[], now: string) {
  for (const t of tickets) {
    await tx`
      insert into public.push_tickets (ticket_id, user_id, token, created_at)
      values (${t.ticketId}, ${t.userId}, ${t.token}, ${now})
      on conflict (ticket_id) do nothing`;
  }
}

/** Tickets old enough for Expo to have a receipt, oldest first. */
export async function readDueTickets(tx: Tx, before: string, limit: number): Promise<TicketRow[]> {
  const rows = await tx<{ ticket_id: string; user_id: string; token: string }[]>`
    select ticket_id, user_id, token from public.push_tickets
     where created_at < ${before}
     order by created_at, ticket_id
     limit ${limit}`;
  return rows.map((r) => ({ ticketId: r.ticket_id, userId: r.user_id, token: r.token }));
}

export async function deleteTickets(tx: Tx, ticketIds: readonly string[]): Promise<void> {
  if (ticketIds.length === 0) return;
  await tx`delete from public.push_tickets where ticket_id = any(${[...ticketIds]}::text[])`;
}

/** Expo keeps receipts for 24 hours: older tickets can't be checked any more. */
export async function forgetTicketsBefore(tx: Tx, before: string): Promise<void> {
  await tx`delete from public.push_tickets where created_at < ${before}`;
}

/** R40: tokens Expo says are gone, for every account that holds them. */
export async function deleteDeadTokens(tx: Tx, tokens: readonly string[]): Promise<void> {
  if (tokens.length === 0) return;
  await tx`delete from public.push_tokens where token = any(${[...tokens]}::text[])`;
}
