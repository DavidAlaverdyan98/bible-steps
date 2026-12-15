import type { ChallengeSummary } from '../_shared/challenges.ts';
import { z } from '../_shared/deps.ts';
import { CHALLENGE_MAX_MEMBERS, CHALLENGE_TARGETS } from '../_shared/domain/config.ts';

/* POST /functions/v1/challenges (R38, R39, D21, D78). Unknown fields are refused on every action. */

const uuid = z.uuid().transform((s) => s.toLowerCase());

const target = z.union(CHALLENGE_TARGETS.map((t) => z.literal(t)));

export const ChallengesSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list') }),
  z.strictObject({
    action: z.literal('create'),
    target,
    friendIds: z
      .array(uuid)
      .min(1)
      .max(CHALLENGE_MAX_MEMBERS - 1),
  }),
  z.strictObject({
    action: z.literal('invite'),
    challengeId: uuid,
    friendId: uuid,
  }),
  z.strictObject({ action: z.literal('join'), challengeId: uuid }),
  z.strictObject({ action: z.literal('leave'), challengeId: uuid }),
]);

export type ChallengesRequest = z.infer<typeof ChallengesSchema>;

export type ChallengesResponse =
  { challenges: ChallengeSummary[] } | { challenge: ChallengeSummary } | { left: true };
