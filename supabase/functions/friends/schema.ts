import { z } from '../_shared/deps.ts';
import { REPORT_REASONS } from '../_shared/domain/config.ts';

/* POST /functions/v1/friends (R34, R36, D20, D75, D76). Unknown fields are refused on every action. */

const uuid = z.uuid().transform((s) => s.toLowerCase());

const inviteCode = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);

const noNul = (s: string) => !s.includes('\0');

export const FriendsSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create_invite') }),
  z.strictObject({ action: z.literal('revoke_invite'), inviteId: uuid }),
  z.strictObject({ action: z.literal('preview_invite'), code: inviteCode }),
  z.strictObject({ action: z.literal('open_invite'), code: inviteCode }),
  z.strictObject({
    action: z.literal('search'),
    username: z.string().trim().min(1).max(64).refine(noNul, 'Must not contain NUL bytes.'),
  }),
  z.strictObject({ action: z.literal('send_request'), targetUserId: uuid }),
  z.strictObject({ action: z.literal('accept_request'), targetUserId: uuid }),
  z.strictObject({ action: z.literal('decline_request'), targetUserId: uuid }),
  z.strictObject({ action: z.literal('cancel_request'), targetUserId: uuid }),
  z.strictObject({ action: z.literal('remove_friend'), targetUserId: uuid }),
  z.strictObject({ action: z.literal('block'), targetUserId: uuid }),
  z.strictObject({ action: z.literal('unblock'), targetUserId: uuid }),
  z.strictObject({
    action: z.literal('report'),
    targetUserId: uuid,
    reason: z.enum(REPORT_REASONS),
    note: z.string().refine(noNul, 'Must not contain NUL bytes.').optional(),
  }),
]);

export type FriendsRequest = z.infer<typeof FriendsSchema>;

export type InviterPreview = { username: string | null; avatarId: string | null };

export type FriendsResponse =
  | { invite: { id: string; code: string; expiresAt: string; uses: number; maxUses: number } }
  | { revoked: true }
  | { inviter: InviterPreview }
  | { status: 'pending'; inviter: InviterPreview }
  | { user: { userId: string; username: string; avatarId: string | null } }
  | { status: 'pending' | 'accepted' }
  | { declined: true }
  | { cancelled: true }
  | { removed: true }
  | { blocked: true }
  | { unblocked: true }
  | { reported: true };
