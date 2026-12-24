import { z } from 'zod';

import { AVATAR_IDS, type AvatarId } from '@/domain/avatars.ts';
import type { ReportReason } from '@/domain/config.ts';
import { ok, type Result } from '@/lib/result';

import type { ApiError } from './backend';

/* What the Friends screens need from the server (R34–R36, D20, D75–D77): three read-only lists
   (get_friends, get_friend_requests, get_blocked_users) and the friends Edge Function's actions.
   Every reply is checked with Zod; an unknown avatar shows as the default one. */

const avatar = z
  .string()
  .nullable()
  .transform((a): AvatarId | null =>
    (AVATAR_IDS as readonly string[]).includes(a ?? '') ? (a as AvatarId) : null,
  );

/** R35: what a friend shares, and nothing else. */
export type Friend = {
  userId: string;
  username: string;
  avatarId: AvatarId | null;
  streak: number;
  courseIds: string[];
  /** D92: shows the supporter badge (active supporter AND badge turned on). */
  supporter: boolean;
};
export type FriendRequest = {
  userId: string;
  username: string;
  avatarId: AvatarId | null;
  direction: 'incoming' | 'outgoing';
};
export type BlockedUser = { userId: string; username: string; avatarId: AvatarId | null };
export type FoundUser = BlockedUser;
export type InviterPreview = { username: string | null; avatarId: AvatarId | null };
export type Invite = { id: string; code: string; expiresAt: string };

export const FriendRowSchema = z
  .object({
    friend_id: z.string(),
    username: z.string(),
    avatar_id: avatar,
    current_streak: z.number().int().nonnegative(),
    active_course_ids: z.array(z.string()).nullable(),
    // D92: missing from servers older than the badge: no badge.
    supporter: z.boolean().optional().default(false),
  })
  .transform((r): Friend => ({
    userId: r.friend_id,
    username: r.username,
    avatarId: r.avatar_id,
    streak: r.current_streak,
    courseIds: r.active_course_ids ?? [],
    supporter: r.supporter,
  }));
export const RequestRowSchema = z
  .object({
    user_id: z.string(),
    username: z.string(),
    avatar_id: avatar,
    direction: z.enum(['incoming', 'outgoing']),
  })
  .transform((r): FriendRequest => ({
    userId: r.user_id,
    username: r.username,
    avatarId: r.avatar_id,
    direction: r.direction,
  }));
export const BlockedRowSchema = z
  .object({ user_id: z.string(), username: z.string(), avatar_id: avatar })
  .transform((r): BlockedUser => ({
    userId: r.user_id,
    username: r.username,
    avatarId: r.avatar_id,
  }));

export const InviteReplySchema = z.object({
  invite: z.object({ id: z.string(), code: z.string(), expiresAt: z.string() }),
});
export const PreviewReplySchema = z.object({
  inviter: z.object({ username: z.string().nullable(), avatarId: avatar }),
});
export const FoundReplySchema = z.object({
  user: z.object({ userId: z.string(), username: z.string(), avatarId: avatar }),
});
export const StatusReplySchema = z.object({ status: z.enum(['pending', 'accepted']) });
export const DoneReplySchema = z.record(z.string(), z.unknown());

/** The friends function's actions that only need a yes (D76 shapes). */
export type PersonAction =
  'accept_request' | 'decline_request' | 'cancel_request' | 'remove_friend' | 'block' | 'unblock';

export type FriendsApi = {
  friends(): Promise<Result<Friend[], ApiError>>;
  requests(): Promise<Result<FriendRequest[], ApiError>>;
  blocked(): Promise<Result<BlockedUser[], ApiError>>;
  createInvite(): Promise<Result<Invite, ApiError>>;
  revokeInvite(inviteId: string): Promise<Result<true, ApiError>>;
  previewInvite(code: string): Promise<Result<InviterPreview, ApiError>>;
  /** D20: sends a request that the inviter still has to accept. */
  openInvite(code: string): Promise<Result<'pending' | 'accepted', ApiError>>;
  /** R34: exact username only; `not_found` otherwise. */
  search(username: string): Promise<Result<FoundUser, ApiError>>;
  sendRequest(userId: string): Promise<Result<'pending' | 'accepted', ApiError>>;
  act(action: PersonAction, userId: string): Promise<Result<true, ApiError>>;
  report(userId: string, reason: ReportReason, note?: string): Promise<Result<true, ApiError>>;
};

type Call = <T>(
  name: string,
  body: Record<string, unknown>,
  schema: z.ZodType<T>,
) => Promise<Result<T, ApiError>>;
type ReadList = <T>(fn: string, row: z.ZodType<T>) => Promise<Result<T[], ApiError>>;

/** The friends API over a function caller and a read-only list reader (Supabase or a fake). */
export function friendsApiOver(call: Call, list: ReadList): FriendsApi {
  const friends = <T>(body: Record<string, unknown>, schema: z.ZodType<T>) =>
    call('friends', body, schema);
  const yes = async (body: Record<string, unknown>): Promise<Result<true, ApiError>> => {
    const reply = await friends(body, DoneReplySchema);
    return reply.ok ? ok(true as const) : reply;
  };
  return {
    friends: () => list('get_friends', FriendRowSchema),
    requests: () => list('get_friend_requests', RequestRowSchema),
    blocked: () => list('get_blocked_users', BlockedRowSchema),
    async createInvite() {
      const reply = await friends({ action: 'create_invite' }, InviteReplySchema);
      return reply.ok ? ok(reply.value.invite) : reply;
    },
    revokeInvite: (inviteId) => yes({ action: 'revoke_invite', inviteId }),
    async previewInvite(code) {
      const reply = await friends({ action: 'preview_invite', code }, PreviewReplySchema);
      return reply.ok ? ok(reply.value.inviter) : reply;
    },
    async openInvite(code) {
      const reply = await friends({ action: 'open_invite', code }, StatusReplySchema);
      return reply.ok ? ok(reply.value.status) : reply;
    },
    async search(username) {
      const reply = await friends({ action: 'search', username }, FoundReplySchema);
      return reply.ok ? ok(reply.value.user) : reply;
    },
    async sendRequest(targetUserId) {
      const reply = await friends({ action: 'send_request', targetUserId }, StatusReplySchema);
      return reply.ok ? ok(reply.value.status) : reply;
    },
    act: (action, targetUserId) => yes({ action, targetUserId }),
    report: (targetUserId, reason, note) =>
      yes({
        action: 'report',
        targetUserId,
        reason,
        ...(note !== undefined && note.trim() !== '' && { note: note.trim() }),
      }),
  };
}
