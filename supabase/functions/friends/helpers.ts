import type { TransactionSql } from '../_shared/deps.ts';
import {
  FRIEND_REQUEST_CANCEL_COOLDOWN_HOURS,
  FRIEND_REQUEST_DECLINE_COOLDOWN_DAYS,
} from '../_shared/domain/config.ts';
import { cooldownActive, isRateLimited } from '../_shared/domain/friends.ts';
import type { Outcome } from '../_shared/endpoint.ts';
import * as store from './store.ts';

/* Shared outcomes and rate-limit / cooldown helpers for the `friends` handlers (D76). */

const MS_PER_HOUR = 3_600_000;

export const RATE_LIMITED: Outcome<never> = {
  ok: false,
  status: 429,
  code: 'rate_limited',
  message: 'Too many requests. Try again later.',
};
export const INVITE_INVALID: Outcome<never> = {
  ok: false,
  status: 404,
  code: 'invite_invalid',
  message: 'This invite is not valid.',
};
export const NOT_FOUND: Outcome<never> = {
  ok: false,
  status: 404,
  code: 'not_found',
  message: 'User not found.',
};
export const REQUEST_NOT_FOUND: Outcome<never> = {
  ok: false,
  status: 404,
  code: 'request_not_found',
  message: 'Friend request not found.',
};
export const CANNOT_SELF: Outcome<never> = {
  ok: false,
  status: 400,
  code: 'cannot_friend_self',
  message: 'You cannot do this with your own account.',
};

const oneHourBefore = (now: string) => new Date(Date.parse(now) - MS_PER_HOUR).toISOString();

export async function checkHourlyLimit(
  tx: TransactionSql,
  userId: string,
  kind: store.HourlyRateKind,
  maxCount: number,
  now: string,
): Promise<boolean> {
  const recent = await store.readRecentRateTimestamps(tx, userId, kind, oneHourBefore(now));
  return isRateLimited(recent, now, 1, maxCount);
}

export async function checkPairCooldown(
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

export function existingFriendshipError(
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
