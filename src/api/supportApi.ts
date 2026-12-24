import { z } from 'zod';

import type { SupportSummary } from '@/domain/supportPayments.ts';
import { ok, type Result } from '@/lib/result';

import type { ApiError } from './backend';

/* D92: the support server: verify-support (after a purchase, at start, and Restore purchases)
   and get_support_status() (the signed-in user only). Every reply is checked with Zod. */

const store = z.enum(['google', 'apple']);

const SummarySchema = z.object({
  isSupporter: z.boolean(),
  store: store.nullable(),
  planId: z.string().nullable(),
  isCancelled: z.boolean(),
  paidUntil: z.string().nullable(),
  lamps: z.array(z.string()),
  // Missing from servers older than the badge setting.
  badgeVisible: z.boolean().optional().default(false),
});

export const VerifyReplySchema = z.object({
  support: SummarySchema,
  otherStores: z.array(store).default([]),
  purchase: z.object({
    kind: z.enum(['monthly', 'once']),
    status: z.enum([
      'active',
      'cancelled',
      'grace_period',
      'on_hold',
      'expired',
      'refunded',
      'replaced',
      'pending',
    ]),
  }),
});
export type VerifyReply = z.infer<typeof VerifyReplySchema>;

export const StatusRowSchema = z
  .object({
    is_supporter: z.boolean(),
    store: store.nullable(),
    plan_id: z.string().nullable(),
    is_cancelled: z.boolean(),
    paid_until: z.string().nullable(),
    lamps: z.array(z.string()).nullable(),
    badge_visible: z.boolean().optional().default(false),
  })
  .transform((r): SupportSummary => ({
    isSupporter: r.is_supporter,
    store: r.store,
    planId: r.plan_id,
    isCancelled: r.is_cancelled,
    paidUntil: r.paid_until,
    lamps: r.lamps ?? [],
    badgeVisible: r.badge_visible,
  }));

/** The store's proof of one purchase, as verify-support takes it (never a price or a date). */
export type PurchaseProof =
  | { store: 'google'; purchaseToken: string; productId: string }
  | { store: 'apple'; transactionId: string };

export type SupportApi = {
  verify(proof: PurchaseProof): Promise<Result<VerifyReply, ApiError>>;
  status(): Promise<Result<SupportSummary, ApiError>>;
};

type Call = <T>(
  name: string,
  body: Record<string, unknown>,
  schema: z.ZodType<T>,
) => Promise<Result<T, ApiError>>;
type ReadList = <T>(fn: string, row: z.ZodType<T>) => Promise<Result<T[], ApiError>>;

const NO_SUPPORT: SupportSummary = {
  isSupporter: false,
  store: null,
  planId: null,
  isCancelled: false,
  paidUntil: null,
  lamps: [],
  badgeVisible: false,
};

export function supportApiOver(call: Call, list: ReadList): SupportApi {
  return {
    verify: (proof) => call('verify-support', proof, VerifyReplySchema),
    async status() {
      const rows = await list('get_support_status', StatusRowSchema);
      return rows.ok ? ok(rows.value[0] ?? NO_SUPPORT) : rows;
    },
  };
}
