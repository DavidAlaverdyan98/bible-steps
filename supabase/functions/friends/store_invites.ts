import type { TransactionSql } from '../_shared/deps.ts';
import {
  FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS,
  FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS,
} from '../_shared/domain/config.ts';

/* Invite links and social rate-limit queries for the `friends` Edge Function (D20, D76). */

type Tx = TransactionSql;
export type HourlyRateKind = 'request' | 'search' | 'invite' | 'block' | 'report';
export type RateEventKind = HourlyRateKind | 'decline' | 'cancel';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export type InviteRow = {
  id: string;
  userId: string;
  expiresAt: string;
  uses: number;
  maxUses: number;
  revokedAt: string | null;
};

type InviteDb = {
  id: string;
  user_id: string;
  expires_at: Date;
  uses: number;
  max_uses: number;
  revoked_at: Date | null;
};

function toInviteRow(r: InviteDb): InviteRow {
  return {
    id: r.id,
    userId: r.user_id,
    expiresAt: r.expires_at.toISOString(),
    uses: r.uses,
    maxUses: r.max_uses,
    revokedAt: r.revoked_at ? r.revoked_at.toISOString() : null,
  };
}

export async function insertInvite(
  tx: Tx,
  userId: string,
  tokenHash: string,
  createdAt: string,
  expiresAt: string,
  maxUses: number,
): Promise<InviteRow> {
  const rows = await tx<InviteDb[]>`
    insert into public.invites (token_hash, user_id, created_at, expires_at, uses, max_uses)
    values (${tokenHash}, ${userId}, ${createdAt}, ${expiresAt}, 0, ${maxUses})
    returning id, user_id, expires_at, uses, max_uses, revoked_at`;
  const r = rows[0];
  if (!r) throw new Error('insertInvite returned no row');
  return toInviteRow(r);
}

export async function revokeInvite(
  tx: Tx,
  userId: string,
  inviteId: string,
  now: string,
): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    update public.invites
       set revoked_at = coalesce(revoked_at, ${now})
     where id = ${inviteId}
       and user_id = ${userId}
    returning id`;
  return rows.length > 0;
}

export async function findInviteByHash(
  tx: Tx,
  tokenHash: string,
  opts: { forUpdate?: boolean } = {},
): Promise<InviteRow | null> {
  const rows = opts.forUpdate
    ? await tx<InviteDb[]>`
        select id, user_id, expires_at, uses, max_uses, revoked_at
          from public.invites
         where token_hash = ${tokenHash}
         for update`
    : await tx<InviteDb[]>`
        select id, user_id, expires_at, uses, max_uses, revoked_at
          from public.invites
         where token_hash = ${tokenHash}`;
  return rows[0] ? toInviteRow(rows[0]) : null;
}

export async function incrementInviteUses(tx: Tx, inviteId: string): Promise<boolean> {
  const rows = await tx<{ id: string }[]>`
    update public.invites
       set uses = uses + 1
     where id = ${inviteId}
       and uses < max_uses
    returning id`;
  return rows.length > 0;
}

export async function readRecentRateTimestamps(
  tx: Tx,
  userId: string,
  kind: HourlyRateKind,
  since: string,
): Promise<string[]> {
  const rows = await tx<{ created_at: Date }[]>`
    select created_at
      from public.social_rate_events
     where user_id = ${userId}
       and kind = ${kind}
       and created_at > ${since}`;
  return rows.map((r) => r.created_at.toISOString());
}

export async function readLastPairCooldown(
  tx: Tx,
  userId: string,
  targetId: string,
  kind: 'decline' | 'cancel',
): Promise<string | null> {
  const rows = await tx<{ created_at: Date }[]>`
    select created_at
      from public.social_rate_events
     where user_id = ${userId}
       and target_id = ${targetId}
       and kind = ${kind}
     order by created_at desc
     limit 1`;
  return rows[0] ? rows[0].created_at.toISOString() : null;
}

export async function recordRateEvent(
  tx: Tx,
  userId: string,
  kind: RateEventKind,
  targetId: string | null,
  now: string,
): Promise<void> {
  const nowMs = Date.parse(now);
  const cutoff1h = new Date(nowMs - MS_PER_HOUR).toISOString();
  const cutoffCancel = new Date(
    nowMs - FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS * MS_PER_HOUR,
  ).toISOString();
  const cutoffDecline = new Date(
    nowMs - FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS * MS_PER_DAY,
  ).toISOString();
  await tx`
    delete from public.social_rate_events
     where user_id = ${userId}
       and (
         (kind in ('request', 'search', 'invite', 'block', 'report') and created_at <= ${cutoff1h})
         or (kind = 'cancel' and created_at <= ${cutoffCancel})
         or (kind = 'decline' and created_at <= ${cutoffDecline})
       )`;
  await tx`
    insert into public.social_rate_events (user_id, kind, target_id, created_at)
    values (${userId}, ${kind}, ${targetId}, ${now})`;
}
