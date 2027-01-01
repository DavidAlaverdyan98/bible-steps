import { z } from 'zod';

import { HEROES_PLANS } from '@/domain/heroesBilling.ts';
import { err, ok, type Result } from '@/lib/result';

import type { ApiError } from './backend';

/* D108: the Bible Heroes server. verify-heroes (after a purchase or "Restore purchases", guest or
   account), claim-heroes (an account takes an unclaimed purchase), heroes-access (the current
   access) and heroes-pack (a short-lived download link for one hero and language). Proofs go only
   in the HTTPS body; they are never logged or saved on the phone. Every reply is checked with Zod. */

const store = z.enum(['google', 'apple']);
const plan = z.enum(HEROES_PLANS);
const status = z.enum([
  'active',
  'cancelled',
  'grace_period',
  'on_hold',
  'expired',
  'refunded',
  'replaced',
  'pending',
]);

export const HeroesAccessSchema = z.object({
  status,
  plan,
  nextPlan: plan.nullable(),
  store,
  isTest: z.boolean(),
  simulated: z.boolean(),
  renews: z.boolean(),
  paidUntil: z.string().nullable(),
  graceUntil: z.string().nullable(),
  accessUntil: z.string().nullable(),
  offlineUntil: z.string().nullable(),
  verifiedAt: z.string(),
  mine: z.boolean(),
});
export type HeroesAccessInfo = z.infer<typeof HeroesAccessSchema>;
const ReplySchema = z.object({ access: HeroesAccessSchema.nullable() });

export const SIM_ACTIONS = ['cancel', 'resume', 'expire', 'refund', 'grace', 'hold', 'change_plan'] as const;
export type SimAction = (typeof SIM_ACTIONS)[number];

/** What the store (or, in development and preview, the simulated store) proves. */
export type HeroesProof =
  | { store: 'apple'; signedTransaction: string }
  | { store: 'google'; purchaseToken: string }
  | {
      store: 'simulated';
      platform: 'apple' | 'google';
      token: string;
      plan?: (typeof HEROES_PLANS)[number];
      action?: SimAction;
    };

export type HeroesError =
  | 'offline'
  /** The purchase belongs to an account: sign in to it (guests), never who it is. */
  | 'claimed'
  | 'other_account'
  /** The store is still confirming a plan change. */
  | 'pending'
  | 'not_found'
  | 'consent_required'
  | 'rate_limited'
  | 'unavailable'
  | 'failed';

export const PackLinkSchema = z.object({
  /** A signed Storage path on this app's Supabase project, valid for a few minutes. */
  path: z.string().regex(/^\/storage\/v1\/object\/sign\/heroes-premium\/private\/bible-people\/[a-z]+\/level-\d+-[0-9a-f]{16}\.json\?token=[A-Za-z0-9._-]+$/),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  version: z.int().positive(),
  lessons: z.int().positive(),
  expiresAt: z.string(),
});
export type PackLink = z.infer<typeof PackLinkSchema>;

export type HeroesApi = {
  verify(proof: HeroesProof): Promise<Result<HeroesAccessInfo | null, HeroesError>>;
  claim(proof: HeroesProof): Promise<Result<HeroesAccessInfo | null, HeroesError>>;
  /** Without a proof: the signed-in account's access. */
  access(proof?: HeroesProof): Promise<Result<HeroesAccessInfo | null, HeroesError>>;
  pack(
    level: number,
    lang: string,
    proof?: HeroesProof,
  ): Promise<Result<PackLink, HeroesError | 'locked'>>;
};

type Call = <T>(
  name: string,
  body: Record<string, unknown>,
  schema: z.ZodType<T>,
) => Promise<Result<T, ApiError>>;

export function heroesError(e: ApiError): HeroesError {
  if (e.kind === 'offline') return 'offline';
  if (e.kind !== 'server') return 'failed';
  switch (e.code) {
    case 'purchase_claimed':
      return 'claimed';
    case 'purchase_other_account':
      return 'other_account';
    case 'verification_pending':
      return 'pending';
    case 'purchase_not_found':
      return 'not_found';
    case 'consent_required':
      return 'consent_required';
    case 'rate_limited':
      return 'rate_limited';
    case 'store_unreachable':
    case 'store_not_available':
    case 'not_configured':
      return 'unavailable';
    default:
      return 'failed';
  }
}

export function heroesApiOver(call: Call): HeroesApi {
  const access = async (name: string, body: Record<string, unknown>) => {
    const r = await call(name, body, ReplySchema);
    return r.ok ? ok(r.value.access) : err(heroesError(r.error));
  };
  return {
    verify: (proof) => access('verify-heroes', { proof }),
    claim: (proof) => access('claim-heroes', { proof }),
    access: (proof) => access('heroes-access', proof ? { proof } : {}),
    async pack(level, lang, proof) {
      const r = await call('heroes-pack', { level, lang, ...(proof && { proof }) }, PackLinkSchema);
      if (r.ok) return r;
      if (r.error.kind === 'server' && r.error.code === 'no_access') return err('locked');
      return err(heroesError(r.error));
    },
  };
}
