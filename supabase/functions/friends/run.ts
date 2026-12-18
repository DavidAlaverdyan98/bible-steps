import {
  cancelInvitationsOnBlock,
  cancelInvitationsOnUnfriend,
} from '../_shared/challenges.ts';
import type { TransactionSql } from '../_shared/deps.ts';
import {
  FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS,
  FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS,
  INVITE_MAX_USES,
  MAX_BLOCKS_PER_HOUR,
  MAX_FRIEND_REQUESTS_PER_HOUR,
  MAX_FRIEND_SEARCHES_PER_HOUR,
  MAX_INVITES_CREATED_PER_HOUR,
  MAX_REPORTS_PER_HOUR,
  type ReportReason,
} from '../_shared/domain/config.ts';
import {
  canonicalPair,
  cooldownActive,
  inviteExpiry,
  isInviteUsable,
  isRateLimited,
  normalizeReportNote,
} from '../_shared/domain/friends.ts';
import type { Outcome } from '../_shared/endpoint.ts';
import * as sharedStore from '../_shared/store.ts';
import type { FriendsRequest, FriendsResponse } from './schema.ts';
import * as store from './store.ts';

/* POST /functions/v1/friends: invites, exact username search, friend requests, remove, block,
   unblock and report (R34, R36, R37, D20, D75, D76). */

const MS_PER_HOUR = 3_600_000;

const RATE_LIMITED: Outcome<never> = {
  ok: false,
  status: 429,
  code: 'rate_limited',
  message: 'Too many requests. Try again later.',
};
const INVITE_INVALID: Outcome<never> = {
  ok: false,
  status: 404,
  code: 'invite_invalid',
  message: 'This invite is not valid.',
};
const NOT_FOUND: Outcome<never> = {
  ok: false,
  status: 404,
  code: 'not_found',
  message: 'User not found.',
};
const REQUEST_NOT_FOUND: Outcome<never> = {
  ok: false,
  status: 404,
  code: 'request_not_found',
  message: 'Friend request not found.',
};
const CANNOT_SELF: Outcome<never> = {
  ok: false,
  status: 400,
  code: 'cannot_friend_self',
  message: 'You cannot do this with your own account.',
};

function generateInviteCode(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hashInviteCode(code: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const oneHourBefore = (now: string) => new Date(Date.parse(now) - MS_PER_HOUR).toISOString();

async function checkHourlyLimit(
  tx: TransactionSql,
  userId: string,
  kind: store.HourlyRateKind,
  maxCount: number,
  now: string,
): Promise<boolean> {
  const recent = await store.readRecentRateTimestamps(tx, userId, kind, oneHourBefore(now));
  return isRateLimited(recent, now, 1, maxCount);
}

async function checkPairCooldown(
  tx: TransactionSql,
  userId: string,
  targetId: string,
  now: string,
): Promise<boolean> {
  const lastDecline = await store.readLastPairCooldown(tx, userId, targetId, 'decline');
  if (cooldownActive(lastDecline, now, FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS * 24)) return true;
  const lastCancel = await store.readLastPairCooldown(tx, userId, targetId, 'cancel');
  return cooldownActive(lastCancel, now, FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS);
}

function existingFriendshipError(
  existing: store.FriendshipRow,
  userId: string,
): Outcome<never> {
  if (existing.status === 'accepted') {
    return { ok: false, status: 409, code: 'already_friends', message: 'Already friends.' };
  }
  if (existing.requestedBy === userId) {
    return {
      ok: false,
      status: 409,
      code: 'request_already_sent',
      message: 'Friend request already sent.',
    };
  }
  return {
    ok: false,
    status: 409,
    code: 'request_already_pending',
    message: 'This person already sent you a friend request.',
  };
}

export async function runFriends(
  tx: TransactionSql,
  userId: string,
  input: FriendsRequest,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  const profile = await sharedStore.readProfile(tx, userId);
  if (!profile) return { ok: false, status: 404, code: 'no_profile', message: 'No profile.' };
  if (!profile.consented) {
    return { ok: false, status: 403, code: 'consent_required', message: 'Accept the terms first.' };
  }

  switch (input.action) {
    case 'create_invite':
      return handleCreateInvite(tx, userId, now);
    case 'revoke_invite':
      return handleRevokeInvite(tx, userId, input.inviteId, now);
    case 'preview_invite':
      return handlePreviewInvite(tx, userId, input.code, now);
    case 'open_invite':
      return handleOpenInvite(tx, userId, input.code, now);
    case 'search':
      return handleSearch(tx, userId, input.username, now);
    case 'send_request':
      return handleSendRequest(tx, userId, input.targetUserId, now);
    case 'accept_request':
      return handleAcceptRequest(tx, userId, input.targetUserId, now);
    case 'decline_request':
      return handleDeclineRequest(tx, userId, input.targetUserId, now);
    case 'cancel_request':
      return handleCancelRequest(tx, userId, input.targetUserId, now);
    case 'remove_friend':
      return handleRemoveFriend(tx, userId, input.targetUserId);
    case 'block':
      return handleBlock(tx, userId, input.targetUserId, now);
    case 'unblock':
      return handleUnblock(tx, userId, input.targetUserId);
    case 'report':
      return handleReport(tx, userId, input.targetUserId, input.reason, input.note, now);
  }
}

async function handleCreateInvite(
  tx: TransactionSql,
  userId: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  await store.lockSocialUser(tx, userId);
  if (await checkHourlyLimit(tx, userId, 'invite', MAX_INVITES_CREATED_PER_HOUR, now)) {
    return RATE_LIMITED;
  }
  await store.recordRateEvent(tx, userId, 'invite', null, now);
  const code = generateInviteCode();
  const tokenHash = await hashInviteCode(code);
  const row = await store.insertInvite(
    tx,
    userId,
    tokenHash,
    now,
    inviteExpiry(now),
    INVITE_MAX_USES,
  );
  return {
    ok: true,
    body: {
      invite: {
        id: row.id,
        code,
        expiresAt: row.expiresAt,
        uses: row.uses,
        maxUses: row.maxUses,
      },
    },
  };
}

async function handleRevokeInvite(
  tx: TransactionSql,
  userId: string,
  inviteId: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  await store.lockSocialUser(tx, userId);
  const revoked = await store.revokeInvite(tx, userId, inviteId, now);
  if (!revoked) {
    return { ok: false, status: 404, code: 'invite_not_found', message: 'Invite not found.' };
  }
  return { ok: true, body: { revoked: true } };
}

async function handlePreviewInvite(
  tx: TransactionSql,
  userId: string,
  code: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  await store.lockSocialUser(tx, userId);
  if (await checkHourlyLimit(tx, userId, 'search', MAX_FRIEND_SEARCHES_PER_HOUR, now)) {
    return RATE_LIMITED;
  }
  await store.recordRateEvent(tx, userId, 'search', null, now);

  const invite = await store.findInviteByHash(tx, await hashInviteCode(code));
  if (!invite) return INVITE_INVALID;
  if (invite.userId === userId) return CANNOT_SELF;
  if (!isInviteUsable(invite, now) || (await store.isBlockedEitherWay(tx, userId, invite.userId))) {
    return INVITE_INVALID;
  }
  const inviter = await store.readPublicIdentity(tx, invite.userId);
  if (!inviter) return INVITE_INVALID;
  return {
    ok: true,
    body: { inviter: { username: inviter.username, avatarId: inviter.avatarId } },
  };
}

async function handleOpenInvite(
  tx: TransactionSql,
  userId: string,
  code: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  const tokenHash = await hashInviteCode(code);
  const peek = await store.findInviteByHash(tx, tokenHash);
  if (!peek) {
    await store.lockSocialUser(tx, userId);
    if (await checkHourlyLimit(tx, userId, 'request', MAX_FRIEND_REQUESTS_PER_HOUR, now)) {
      return RATE_LIMITED;
    }
    await store.recordRateEvent(tx, userId, 'request', null, now);
    return INVITE_INVALID;
  }
  const pair = canonicalPair(userId, peek.userId);
  if (!pair.ok) return CANNOT_SELF;
  const [userA, userB] = pair.value;

  await store.lockSocialPair(tx, userA, userB);
  if (await checkHourlyLimit(tx, userId, 'request', MAX_FRIEND_REQUESTS_PER_HOUR, now)) {
    return RATE_LIMITED;
  }
  const invite = await store.findInviteByHash(tx, tokenHash, { forUpdate: true });
  if (
    !invite ||
    !isInviteUsable(invite, now) ||
    (await store.isBlockedEitherWay(tx, userId, invite.userId))
  ) {
    await store.recordRateEvent(tx, userId, 'request', null, now);
    return INVITE_INVALID;
  }
  const existing = await store.readFriendship(tx, userA, userB);
  if (existing) return existingFriendshipError(existing, userId);
  if (await checkPairCooldown(tx, userId, invite.userId, now)) return RATE_LIMITED;

  const incremented = await store.incrementInviteUses(tx, invite.id);
  if (!incremented) return INVITE_INVALID;
  await store.insertPendingFriendship(tx, userA, userB, userId, now);
  await store.recordRateEvent(tx, userId, 'request', invite.userId, now);
  const inviter = await store.readPublicIdentity(tx, invite.userId);
  return {
    ok: true,
    body: {
      status: 'pending',
      inviter: { username: inviter?.username ?? null, avatarId: inviter?.avatarId ?? null },
    },
  };
}

async function handleSearch(
  tx: TransactionSql,
  userId: string,
  username: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  await store.lockSocialUser(tx, userId);
  if (await checkHourlyLimit(tx, userId, 'search', MAX_FRIEND_SEARCHES_PER_HOUR, now)) {
    return RATE_LIMITED;
  }
  await store.recordRateEvent(tx, userId, 'search', null, now);
  const found = await store.findByExactUsername(tx, userId, username);
  if (!found) return NOT_FOUND;
  return { ok: true, body: { user: found } };
}

async function handleSendRequest(
  tx: TransactionSql,
  userId: string,
  targetUserId: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  const pair = canonicalPair(userId, targetUserId);
  if (!pair.ok) return CANNOT_SELF;
  const [userA, userB] = pair.value;

  await store.lockSocialPair(tx, userA, userB);
  if (await checkHourlyLimit(tx, userId, 'request', MAX_FRIEND_REQUESTS_PER_HOUR, now)) {
    return RATE_LIMITED;
  }
  const target = await store.readPublicIdentity(tx, targetUserId);
  if (!target || (await store.isBlockedEitherWay(tx, userId, targetUserId))) {
    await store.recordRateEvent(tx, userId, 'request', null, now);
    return NOT_FOUND;
  }
  const existing = await store.readFriendship(tx, userA, userB);
  if (existing) return existingFriendshipError(existing, userId);
  if (await checkPairCooldown(tx, userId, targetUserId, now)) return RATE_LIMITED;

  await store.insertPendingFriendship(tx, userA, userB, userId, now);
  await store.recordRateEvent(tx, userId, 'request', targetUserId, now);
  return { ok: true, body: { status: 'pending' } };
}

async function handleAcceptRequest(
  tx: TransactionSql,
  userId: string,
  targetUserId: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  const pair = canonicalPair(userId, targetUserId);
  if (!pair.ok) return CANNOT_SELF;
  const [userA, userB] = pair.value;

  await store.lockSocialPair(tx, userA, userB);
  if (await store.isBlockedEitherWay(tx, userId, targetUserId)) return REQUEST_NOT_FOUND;
  const accepted = await store.acceptPendingFriendship(tx, userA, userB, targetUserId, now);
  if (!accepted) return REQUEST_NOT_FOUND;
  return { ok: true, body: { status: 'accepted' } };
}

async function handleDeclineRequest(
  tx: TransactionSql,
  userId: string,
  targetUserId: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  const pair = canonicalPair(userId, targetUserId);
  if (!pair.ok) return CANNOT_SELF;
  const [userA, userB] = pair.value;

  await store.lockSocialPair(tx, userA, userB);
  const declined = await store.deletePendingFriendship(tx, userA, userB, targetUserId);
  if (!declined) return REQUEST_NOT_FOUND;
  // D76: record directional 7-day decline cooldown on the original sender (targetUserId -> userId).
  await store.recordRateEvent(tx, targetUserId, 'decline', userId, now);
  return { ok: true, body: { declined: true } };
}

async function handleCancelRequest(
  tx: TransactionSql,
  userId: string,
  targetUserId: string,
  now: string,
): Promise<Outcome<FriendsResponse>> {
  const pair = canonicalPair(userId, targetUserId);
  if (!pair.ok) return CANNOT_SELF;
  const [userA, userB] = pair.value;

  await store.lockSocialPair(tx, userA, userB);
  const cancelled = await store.deletePendingFriendship(tx, userA, userB, userId);
  if (!cancelled) return REQUEST_NOT_FOUND;
  // D76: record directional 24-hour cancel cooldown on the sender (userId -> targetUserId).
  await store.recordRateEvent(tx, userId, 'cancel', targetUserId, now);
  return { ok: true, body: { cancelled: true } };
}

async function handleRemoveFriend(
  tx: TransactionSql,
  userId: string,
  targetUserId: string,
): Promise<Outcome<FriendsResponse>> {
  const pair = canonicalPair(userId, targetUserId);
  if (!pair.ok) return CANNOT_SELF;
  const [userA, userB] = pair.value;

  await store.lockSocialPair(tx, userA, userB);
  const removed = await store.deleteAcceptedFriendship(tx, userA, userB);
  if (!removed) return NOT_FOUND;
  await cancelInvitationsOnUnfriend(tx, userA, userB); // D78
  return { ok: true, body: { removed: true } };
}

async function handleBlock(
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

async function handleUnblock(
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

async function handleReport(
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
