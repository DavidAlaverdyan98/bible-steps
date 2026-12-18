import type { TransactionSql } from '../_shared/deps.ts';
import {
  INVITE_MAX_USES,
  MAX_FRIEND_REQUESTS_PER_HOUR,
  MAX_FRIEND_SEARCHES_PER_HOUR,
  MAX_INVITES_CREATED_PER_HOUR,
} from '../_shared/domain/config.ts';
import { canonicalPair, inviteExpiry, isInviteUsable } from '../_shared/domain/friends.ts';
import type { Outcome } from '../_shared/endpoint.ts';
import {
  CANNOT_SELF,
  checkHourlyLimit,
  checkPairCooldown,
  existingFriendshipError,
  INVITE_INVALID,
  RATE_LIMITED,
} from './helpers.ts';
import type { FriendsResponse } from './schema.ts';
import * as store from './store.ts';

/* Invite creation, revocation, preview, and opening handlers (R34, D20, D76). */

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

export async function handleCreateInvite(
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

export async function handleRevokeInvite(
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

export async function handlePreviewInvite(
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

export async function handleOpenInvite(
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
