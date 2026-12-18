import type { TransactionSql } from '../_shared/deps.ts';
import type { Outcome } from '../_shared/endpoint.ts';
import * as sharedStore from '../_shared/store.ts';
import {
  handleCreateInvite,
  handleOpenInvite,
  handlePreviewInvite,
  handleRevokeInvite,
} from './invites.ts';
import { handleBlock, handleReport, handleUnblock } from './moderation.ts';
import {
  handleAcceptRequest,
  handleCancelRequest,
  handleDeclineRequest,
  handleRemoveFriend,
  handleSearch,
  handleSendRequest,
} from './requests.ts';
import type { FriendsRequest, FriendsResponse } from './schema.ts';

/* POST /functions/v1/friends: invites, exact username search, friend requests, remove, block,
   unblock and report (R34, R36, R37, D20, D75, D76). */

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
