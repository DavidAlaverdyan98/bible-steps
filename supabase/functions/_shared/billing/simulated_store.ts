import type { Sql } from '../deps.ts';
import { HEROES_GOOGLE_ID, HEROES_PLANS, type HeroesPlan, type HeroesPurchase } from '../domain/heroesBilling.ts';
import { err, ok } from '../domain/result.ts';
import type { PurchaseStatus, SupportStore } from '../domain/supportPurchase.ts';
import type { Lookup, Proof, PurchaseStore } from '../support/types.ts';
import { isLocalServer } from './rate_limit.ts';

/* D106, D108, H9: the simulated store for development and preview builds. It answers like a store
   (renewals, expiry, grace, hold, refunds), so every server rule runs unchanged. Its purchases are
   saved as test purchases (`is_test`) whose ID starts with "sim-": never income, never Support.
   Only the local stack, or a server with HEROES_TEST_PAYMENTS=on (the dev project), accepts it;
   production never sets that secret (docs/runbooks/heroes-setup.md). */

export const SIM_TOKEN = /^sim-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const SIM_ACTIONS = ['cancel', 'resume', 'expire', 'refund', 'grace', 'hold', 'change_plan'] as const;
export type SimAction = (typeof SIM_ACTIONS)[number];

const MONTHS: Record<HeroesPlan, number> = { monthly: 1, quarterly: 3, yearly: 12 };
const GRACE_DAYS = 3;

export function isSimulated(purchaseId: string): boolean {
  return purchaseId.startsWith('sim-');
}

export function simulationAllowed(env: (name: string) => string | undefined): boolean {
  return isLocalServer(env) || env('HEROES_TEST_PAYMENTS') === 'on';
}

function addMonths(iso: string, months: number): string {
  const d = new Date(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString();
}

export type SimSaved = {
  plan: HeroesPlan | null;
  next_plan: HeroesPlan | null;
  status: PurchaseStatus;
  renews: boolean;
  paid_until: Date | null;
  grace_until: Date | null;
  last_order_id: string | null;
};

export type SimRequest = { plan?: HeroesPlan; action?: SimAction };

/** What the simulated store reports now: the saved state, aged to `now`, then the action. */
export function simulate(
  platform: SupportStore,
  token: string,
  saved: SimSaved | null,
  req: SimRequest,
  now: string,
): HeroesPurchase | null {
  const order = () => `SIM.${Date.parse(now)}`;
  let plan: HeroesPlan;
  let next: HeroesPlan | null = null;
  let status: PurchaseStatus;
  let renews: boolean;
  let paidUntil: string | null;
  let graceUntil: string | null = null;
  let orderId: string;
  let revokedAt: string | null = null;
  if (!saved || !saved.plan) {
    if (!req.plan) return null;
    plan = req.plan;
    status = 'active';
    renews = true;
    paidUntil = addMonths(now, MONTHS[plan]);
    orderId = order();
  } else {
    plan = saved.plan;
    next = saved.next_plan;
    status = saved.status;
    renews = saved.renews;
    paidUntil = saved.paid_until?.toISOString() ?? null;
    graceUntil = saved.grace_until?.toISOString() ?? null;
    orderId = saved.last_order_id ?? order();
    // Time passes: renew, expire, or leave grace for hold, as a store would.
    if ((status === 'active' || status === 'cancelled') && paidUntil && paidUntil <= now) {
      if (status === 'active' && renews) {
        if (next) [plan, next] = [next, null];
        while (paidUntil <= now) paidUntil = addMonths(paidUntil, MONTHS[plan]);
        orderId = order();
      } else status = 'expired';
    }
    if (status === 'grace_period' && graceUntil && graceUntil <= now) {
      status = 'on_hold';
      graceUntil = null;
    }
  }
  switch (req.action) {
    case 'cancel':
      if (status === 'active') [status, renews, next] = ['cancelled', false, null];
      break;
    case 'resume':
      if (status === 'cancelled') [status, renews] = ['active', true];
      else if (status === 'on_hold' || status === 'grace_period' || status === 'expired') {
        [status, renews, graceUntil] = ['active', true, null];
        paidUntil = addMonths(now, MONTHS[plan]);
        orderId = order();
      }
      break;
    case 'expire':
      [status, renews, next, paidUntil, graceUntil] = ['expired', false, null, now, null];
      break;
    case 'refund':
      [status, renews, next, revokedAt] = ['refunded', false, null, now];
      break;
    case 'grace':
      if (status === 'active' || status === 'cancelled') {
        status = 'grace_period';
        graceUntil = new Date(Date.parse(now) + GRACE_DAYS * 86_400_000).toISOString();
        paidUntil = now;
      }
      break;
    case 'hold':
      [status, graceUntil, paidUntil] = ['on_hold', null, now];
      break;
    case 'change_plan':
      if (req.plan && req.plan !== plan && status === 'active') next = req.plan;
      break;
  }
  const start = paidUntil ? addMonths(paidUntil, -MONTHS[plan]) : now;
  return {
    store: platform,
    kind: 'heroes',
    storePurchaseId: token,
    productId: platform === 'apple' ? `bibleheroes.${plan}` : HEROES_GOOGLE_ID,
    planId: plan,
    isTest: true,
    accountId: null,
    status,
    renews,
    renewalPlan: renews ? next : null,
    revokedAt,
    orderId,
    paidUntil,
    graceUntil: status === 'grace_period' ? graceUntil : null,
    period: paidUntil ? { start: start < now ? start : now, end: paidUntil, exact: true } : null,
    replacesStorePurchaseId: null,
    needsAcknowledge: false,
    needsConsume: false,
  };
}

/** The simulated store behind the usual store interface. Reads its own saved state. */
export class SimulatedStore implements PurchaseStore {
  constructor(
    readonly store: SupportStore,
    private readonly sql: Sql,
    private readonly now: () => Date,
  ) {}

  async lookup(proof: Proof): Promise<Lookup> {
    if (proof.store !== 'simulated' || proof.platform !== this.store || !SIM_TOKEN.test(proof.token))
      return err('not_found');
    const [saved] = await this.sql<SimSaved[]>`
      select plan, next_plan, status, renews, paid_until, grace_until, last_order_id
      from admin.heroes_subscriptions
      where store=${this.store} and is_test and purchase_id=${proof.token}`;
    const plan = proof.plan && (HEROES_PLANS as readonly string[]).includes(proof.plan) ? proof.plan : undefined;
    const p = simulate(this.store, proof.token, saved ?? null, { plan, action: proof.action }, this.now().toISOString());
    return p ? ok(p) : err('not_found');
  }

  async confirm(): Promise<void> {}
}
