import { cancelInvitationsOnUnfriend } from '../_shared/challenges.ts';
import type { TransactionSql } from '../_shared/deps.ts';
import {
  MAX_FRIEND_REQUESTS_PER_HOUR,
  MAX_FRIEND_SEARCHES_PER_HOUR,
} from '../_shared/domain/config.ts';
import { canonicalPair } from '../_shared/domain/friends.ts';
import type { Outcome } from '../_shared/endpoint.ts';
import {
  CANNOT_SELF,
  checkHourlyLimit,
  checkPairCooldown,
  existingFriendshipError,
  NOT_FOUND,
  RATE_LIMITED,
  REQUEST_NOT_FOUND,
} from './helpers.ts';
import type { FriendsResponse } from './schema.ts';
import * as store from './store.ts';

/* Exact username search and friendship lifecycle handlers (R34, D75, D76). */

export async function handleSearch(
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

export async function handleSendRequest(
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

export async function handleAcceptRequest(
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

export async function handleDeclineRequest(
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

export async function handleCancelRequest(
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

export async function handleRemoveFriend(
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
