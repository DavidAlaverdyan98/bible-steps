import { z } from 'zod';

import { AVATAR_IDS, type AvatarId } from '@/domain/avatars.ts';
import type { ChallengeTarget } from '@/domain/config.ts';
import { ok, type Result } from '@/lib/result';

import type { ApiError } from './backend';

/* What the challenge screens need from the server (R38, R39, D21, D78): the challenges function's
   actions, and the summaries `sync` also sends. Every reply is checked with Zod; an unknown avatar
   shows as the default one. */

const avatar = z
  .string()
  .nullable()
  .transform((a): AvatarId | null =>
    (AVATAR_IDS as readonly string[]).includes(a ?? '') ? (a as AvatarId) : null,
  );

/** D78: what another member sees of a person: never streak or courses. */
export const ChallengeMemberSchema = z.object({
  userId: z.string(),
  username: z.string().nullable(),
  avatarId: avatar,
  /** D92: shows the supporter badge; missing from servers older than the badge. */
  supporter: z.boolean().optional().default(false),
  points: z.int().nonnegative(),
  status: z.enum(['joined', 'invited']),
  isMe: z.boolean(),
});
export type ChallengeMember = z.infer<typeof ChallengeMemberSchema>;

export const ChallengeSummarySchema = z.object({
  id: z.string(),
  target: z.int().positive(),
  startsAt: z.string(),
  endsAt: z.string(),
  status: z.enum(['active', 'completed']),
  myStatus: z.enum(['joined', 'invited']),
  myJoinedAt: z.string().nullable(),
  createdByMe: z.boolean(),
  creator: z.object({ username: z.string().nullable(), avatarId: avatar }).nullable(),
  total: z.int().nonnegative(),
  /** Joined + invited (including hidden members) for the creator only; null for non-creators (D78). */
  seats: z.int().nonnegative().nullable(),
  /** Friends who declined or left (cannot be re-invited, D78): creator only; empty for others. */
  leftUserIds: z.array(z.string()).default([]),
  members: z.array(ChallengeMemberSchema),
});
export type ChallengeSummary = z.infer<typeof ChallengeSummarySchema>;

/**
 * The summaries riding along in the sync reply (R29, D78): a summary this app can't read is
 * dropped, and a list of the wrong shape counts as missing, so they never make the phone throw
 * away the verdicts, the snapshot or the review of a sync.
 */
export const SyncChallengesSchema = z
  .array(z.unknown())
  .optional()
  .catch(undefined)
  .transform((items) =>
    items?.flatMap((item) => {
      const parsed = ChallengeSummarySchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }),
  )
  .optional();

const ListReplySchema = z.object({ challenges: z.array(ChallengeSummarySchema) });
const OneReplySchema = z.object({ challenge: ChallengeSummarySchema });
const LeftReplySchema = z.object({ left: z.literal(true) });

export type ChallengesApi = {
  list(): Promise<Result<ChallengeSummary[], ApiError>>;
  create(target: ChallengeTarget, friendIds: string[]): Promise<Result<ChallengeSummary, ApiError>>;
  invite(challengeId: string, friendId: string): Promise<Result<ChallengeSummary, ApiError>>;
  join(challengeId: string): Promise<Result<ChallengeSummary, ApiError>>;
  /** Leave, or decline an invitation (D78). */
  leave(challengeId: string): Promise<Result<true, ApiError>>;
};

type Call = <T>(
  name: string,
  body: Record<string, unknown>,
  schema: z.ZodType<T>,
) => Promise<Result<T, ApiError>>;

/** The challenges API over a function caller (Supabase or a fake). */
export function challengesApiOver(call: Call): ChallengesApi {
  const one = async (body: Record<string, unknown>) => {
    const reply = await call('challenges', body, OneReplySchema);
    return reply.ok ? ok(reply.value.challenge) : reply;
  };
  return {
    async list() {
      const reply = await call('challenges', { action: 'list' }, ListReplySchema);
      return reply.ok ? ok(reply.value.challenges) : reply;
    },
    create: (target, friendIds) => one({ action: 'create', target, friendIds }),
    invite: (challengeId, friendId) => one({ action: 'invite', challengeId, friendId }),
    join: (challengeId) => one({ action: 'join', challengeId }),
    async leave(challengeId) {
      const reply = await call('challenges', { action: 'leave', challengeId }, LeftReplySchema);
      return reply.ok ? ok(true as const) : reply;
    },
  };
}
