import { cancelInvitationsOnBlock } from '../_shared/challenges.ts';
import type { TransactionSql } from '../_shared/deps.ts';
import {
  MAX_BLOCKS_PER_HOUR,
  MAX_REPORTS_PER_HOUR,
  type ReportReason,
} from '../_shared/domain/config.ts';
import { canonicalPair, normalizeReportNote } from '../_shared/domain/friends.ts';
import type { Outcome } from '../_shared/endpoint.ts';
import { CANNOT_SELF, checkHourlyLimit, NOT_FOUND, RATE_LIMITED } from './helpers.ts';
import type { FriendsResponse } from './schema.ts';
import * as store from './store.ts';

/* Block, unblock, and report handlers (R36, D75, D76). */

export async function handleBlock(
  tx: TransactionSql,
  userId: string,
  targetUserId: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  const pair = canonicalPair(userId, targetUserId);
  if (!pair.ok) return CANNOT_SELF;
  const [userA, userB] = pair.value;

  await store.lockSocialPair(tx, userA, userB);
  if (await checkHourlyLimit(tx, userId, 'block', MAX_BLOCKS_PER_HOUR, now)) {
    return RATE_LIMITED;
  }
  await store.recordRateEvent(tx, userId, 'block', null, now);
  const target = await store.readPublicIdentity(tx, targetUserId);
  if (!target) return NOT_FOUND;
  // R36: blocking also removes any accepted friendship or pending request between the pair.
  await store.deleteAnyFriendship(tx, userA, userB);
  await store.insertBlock(tx, userId, targetUserId, now);
  await cancelInvitationsOnBlock(tx, userA, userB); // D78
  return { ok: true, body: { blocked: true } };
}

export async function handleUnblock(
  tx: TransactionSql,
  userId: string,
  targetUserId: string,
): Promise<Outcome<FriendsResponse>> {
  const pair = canonicalPair(userId, targetUserId);
  if (!pair.ok) return CANNOT_SELF;
  await store.lockSocialUser(tx, userId);
  await store.deleteBlock(tx, userId, targetUserId);
  return { ok: true, body: { unblocked: true } };
}

export async function handleReport(
  tx: TransactionSql,
  userId: string,
  targetUserId: string,
  reason: ReportReason,
  note: string | undefined,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  const pair = canonicalPair(userId, targetUserId);
  if (!pair.ok) return CANNOT_SELF;
  const normalized = normalizeReportNote(note);
  if (!normalized.ok) {
    return {
      ok: false,
      status: 400,
      code: 'note_too_long',
      message: 'Report note must be 200 characters or fewer.',
    };
  }
  await store.lockSocialUser(tx, userId);
  if (await checkHourlyLimit(tx, userId, 'report', MAX_REPORTS_PER_HOUR, now)) {
    return RATE_LIMITED;
  }
  await store.recordRateEvent(tx, userId, 'report', null, now);
  const target = await store.readPublicIdentity(tx, targetUserId);
  if (!target) return NOT_FOUND;
  await store.insertReport(tx, userId, targetUserId, reason, normalized.value, now);
  return { ok: true, body: { reported: true } };
}
