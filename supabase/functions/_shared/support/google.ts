import { z } from '../deps.ts';
import { err, ok, type Result } from '../domain/result.ts';
import { HEROES_GOOGLE_ID, heroesPlan } from '../domain/heroesBilling.ts';
import { readJsonBody } from '../http.ts';
import {
  classifyProduct,
  GOOGLE_SUBSCRIPTION_ID,
  googleGiftStatus,
  googleSubscriptionStatus,
  type StorePurchase,
} from '../domain/supportPurchase.ts';
import { verifyPushToken, type Fetch, type KeySource, type PushCheck } from './google_auth.ts';
import type { Lookup, NoticeHint, NoticeReader, Proof, PurchaseStore, VerifiedPurchase } from './types.ts';

/* D92, Google Play: the Play Developer API and real-time developer notifications.
   https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.subscriptionsv2
   https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.products
   https://developers.google.com/android-publisher/voided-purchases
   https://developer.android.com/google/play/billing/rtdn-reference */

const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';

const SubscriptionV2 = z.object({
  startTime: z.string().optional(),
  subscriptionState: z.string(),
  latestOrderId: z.string().optional(),
  linkedPurchaseToken: z.string().optional(),
  acknowledgementState: z.string().optional(),
  testPurchase: z.object({}).passthrough().optional(),
  externalAccountIdentifiers: z
    .object({ obfuscatedExternalAccountId: z.string().optional() })
    .passthrough()
    .optional(),
  lineItems: z
    .array(
      z
        .object({
          productId: z.string(),
          expiryTime: z.string().optional(),
          latestSuccessfulOrderId: z.string().optional(),
          autoRenewingPlan: z.object({ autoRenewEnabled: z.boolean().optional() }).optional(),
          offerDetails: z.object({ basePlanId: z.string().optional() }).passthrough().optional(),
        })
        .passthrough(),
    )
    .default([]),
});

const ProductPurchase = z.object({
  purchaseState: z.number().int().optional(),
  consumptionState: z.number().int().optional(),
  purchaseType: z.number().int().optional(),
  orderId: z.string().optional(),
  obfuscatedExternalAccountId: z.string().optional(),
});

/** subscriptionsv2 → our shape (pure, tested with sample answers). */
export function fromSubscription(token: string, raw: unknown): Result<VerifiedPurchase, 'unknown_product'> {
  const s = SubscriptionV2.parse(raw);
  // A scheduled change can include a future item without a successful order.
  const owned = s.lineItems.filter((i) => i.latestSuccessfulOrderId);
  const item = s.lineItems.length === 1 ? s.lineItems[0] : owned.length === 1 ? owned[0] : undefined;
  if (item?.productId === HEROES_GOOGLE_ID) {
    const plan = heroesPlan('google', item.productId, item.offerDetails?.basePlanId ?? null);
    const status = googleSubscriptionStatus(s.subscriptionState);
    const expiry = item.expiryTime ?? null;
    const orderId = item.latestSuccessfulOrderId ?? s.latestOrderId ?? null;
    const entitled = ['active', 'cancelled', 'grace_period'].includes(status);
    if (!plan || s.linkedPurchaseToken === token ||
      (entitled && (!expiry || !s.startTime || !orderId || !item.autoRenewingPlan))) {
      return err('unknown_product');
    }
    return ok({
      store: 'google', kind: 'heroes', productId: item.productId, planId: plan,
      storePurchaseId: token, orderId, accountId: null, isTest: s.testPurchase !== undefined,
      status, renews: item.autoRenewingPlan?.autoRenewEnabled === true,
      paidUntil: status === 'pending' || status === 'grace_period' ? null : expiry,
      graceUntil: status === 'grace_period' ? expiry : null,
      period: expiry && s.startTime ? { start: s.startTime, end: expiry, exact: false } : null,
      replacesStorePurchaseId: s.linkedPurchaseToken ?? null,
      needsAcknowledge: entitled && s.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING',
      needsConsume: false,
    });
  }
  const product = item
    ? classifyProduct('google', item.productId, item.offerDetails?.basePlanId ?? null)
    : null;
  if (!item || !product || product.kind !== 'monthly') return err('unknown_product');
  const status = googleSubscriptionStatus(s.subscriptionState);
  const expiry = item.expiryTime ?? null;
  return ok({
    store: 'google',
    storePurchaseId: token,
    orderId: s.latestOrderId ?? item.latestSuccessfulOrderId ?? null,
    accountId: s.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null,
    isTest: s.testPurchase !== undefined,
    kind: 'monthly',
    productId: product.productId,
    planId: product.planId,
    status,
    paidUntil: status === 'pending' ? null : expiry,
    period: expiry && s.startTime ? { start: s.startTime, end: expiry, exact: false } : null,
    replacesStorePurchaseId: s.linkedPurchaseToken ?? null,
    needsAcknowledge: s.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING' && status !== 'pending',
    needsConsume: false,
  });
}

/** purchases.products (a one-time gift) → our shape. */
export function fromProduct(
  token: string,
  productId: string,
  raw: unknown,
): Result<StorePurchase, 'unknown_product'> {
  const product = classifyProduct('google', productId, null);
  if (!product || product.kind !== 'once') return err('unknown_product');
  const g = ProductPurchase.parse(raw);
  const status = googleGiftStatus(g.purchaseState ?? 0);
  return ok({
    store: 'google',
    storePurchaseId: token,
    orderId: g.orderId ?? null,
    accountId: g.obfuscatedExternalAccountId ?? null,
    // purchaseType 0: a license tester's purchase.
    isTest: g.purchaseType === 0,
    kind: 'once',
    productId,
    planId: null,
    status,
    paidUntil: null,
    period: null,
    replacesStorePurchaseId: null,
    needsAcknowledge: false,
    needsConsume: status === 'active' && g.consumptionState === 0,
  });
}

export class GooglePlayStore implements PurchaseStore {
  readonly store = 'google' as const;

  constructor(
    private readonly packageName: string,
    private readonly token: () => Promise<string>,
    private readonly fetchFn: Fetch,
    private readonly nowMs: () => number,
  ) {}

  private async call(method: 'GET' | 'POST', path: string): Promise<Response> {
    const url = `${API}/${encodeURIComponent(this.packageName)}/${path}`;
    return this.fetchFn(url, {
      method,
      headers: { Authorization: `Bearer ${await this.token()}` },
      signal: AbortSignal.timeout(10_000),
    });
  }

  async lookup(proof: Proof): Promise<Lookup> {
    if (proof.store !== 'google' || proof.productId === null) return err('not_found');
    const token = encodeURIComponent(proof.purchaseToken);
    const isSubscription = proof.productId === GOOGLE_SUBSCRIPTION_ID || proof.productId === HEROES_GOOGLE_ID;
    if (!isSubscription && classifyProduct('google', proof.productId, null) === null) {
      return err('unknown_product');
    }
    let res: Response;
    try {
      res = await this.call(
        'GET',
        isSubscription
          ? `purchases/subscriptionsv2/tokens/${token}`
          : `purchases/products/${encodeURIComponent(proof.productId)}/tokens/${token}`,
      );
    } catch {
      return err('unavailable');
    }
    if (res.status === 400 || res.status === 404 || res.status === 410) {
      await res.body?.cancel();
      return err('not_found');
    }
    if (!res.ok) {
      await res.body?.cancel();
      return err('unavailable');
    }
    let parsed: Result<VerifiedPurchase, 'unknown_product'>;
    try {
      const raw: unknown = await res.json();
      parsed = isSubscription
        ? fromSubscription(proof.purchaseToken, raw)
        : fromProduct(proof.purchaseToken, proof.productId, raw);
    } catch {
      return err('unavailable');
    }
    if (!parsed.ok) return parsed;
    if (proof.checkVoided && parsed.value.status !== 'refunded') {
      const voided = await this.isVoided(proof.purchaseToken, isSubscription,
        parsed.value.kind === 'heroes' ? parsed.value.orderId : null);
      if (voided === null) return err('unavailable');
      if (voided) return ok({ ...parsed.value, status: 'refunded', needsAcknowledge: false,
        needsConsume: false, ...(parsed.value.kind === 'heroes' && { revokedAt: voided.at }) });
    }
    return parsed;
  }

  /** Whether Google lists this purchase as refunded or revoked in the last 30 days (null: unknown). */
  private async isVoided(purchaseToken: string, subscription: boolean, orderId: string | null): Promise<{at:string|null} | false | null> {
    const start = this.nowMs() - 30 * 86_400_000 + 60_000;
    let pageToken: string | undefined;
    for (let page = 0; page < 10; page++) {
      const query = new URLSearchParams({ startTime: String(start), maxResults: '1000' });
      if (subscription) query.set('type', '1');
      if (pageToken) query.set('token', pageToken);
      let res: Response;
      try {
        res = await this.call('GET', `purchases/voidedpurchases?${query}`);
      } catch {
        return null;
      }
      if (!res.ok) {
        await res.body?.cancel();
        return null;
      }
      const body = (await res.json()) as {
        voidedPurchases?: { purchaseToken?: string; orderId?: string; voidedTimeMillis?: string }[];
        tokenPagination?: { nextPageToken?: string };
      };
      const match = body.voidedPurchases?.find((v) => v.purchaseToken === purchaseToken &&
        (!orderId || v.orderId === orderId));
      if (match) {
        const at = new Date(Number(match.voidedTimeMillis));
        return {at: Number.isFinite(at.getTime()) ? at.toISOString() : null};
      }
      pageToken = body.tokenPagination?.nextPageToken;
      if (!pageToken) return false;
    }
    return null;
  }

  async confirm(p: VerifiedPurchase): Promise<void> {
    const token = encodeURIComponent(p.storePurchaseId);
    let path: string | null = null;
    if (p.kind !== 'once' && p.needsAcknowledge) {
      path = `purchases/subscriptions/${encodeURIComponent(p.productId)}/tokens/${token}:acknowledge`;
    } else if (p.kind === 'once' && p.needsConsume) {
      path = `purchases/products/${encodeURIComponent(p.productId)}/tokens/${token}:consume`;
    }
    if (path === null) return;
    const res = await this.call('POST', path);
    await res.body?.cancel();
    if (!res.ok) throw new Error('google_confirm_http');
  }
}

const PushBody = z.object({
  message: z.object({ data: z.string().max(20_000), messageId: z.string().max(128).optional() }).passthrough(),
});

const DeveloperNotification = z
  .object({
    packageName: z.string(),
    subscriptionNotification: z.object({ purchaseToken: z.string() }).passthrough().optional(),
    oneTimeProductNotification: z
      .object({ purchaseToken: z.string(), sku: z.string() })
      .passthrough()
      .optional(),
    voidedPurchaseNotification: z
      .object({ purchaseToken: z.string(), productType: z.number().int() })
      .passthrough()
      .optional(),
    testNotification: z.object({}).passthrough().optional(),
  })
  .passthrough();

/** What a Google notice asks us to look up (pure). */
export function hintFromNotification(raw: unknown, packageName: string): Result<NoticeHint, 'invalid'> {
  const n = DeveloperNotification.safeParse(raw);
  if (!n.success || n.data.packageName !== packageName) return err('invalid');
  const { subscriptionNotification: sub, oneTimeProductNotification: one, voidedPurchaseNotification: voided } =
    n.data;
  if (sub) {
    return ok({ kind: 'lookup', proof: { store: 'google', purchaseToken: sub.purchaseToken, productId: GOOGLE_SUBSCRIPTION_ID } });
  }
  if (one) {
    return ok({ kind: 'lookup', proof: { store: 'google', purchaseToken: one.purchaseToken, productId: one.sku } });
  }
  if (voided) {
    return ok({
      kind: 'lookup',
      proof: {
        store: 'google',
        purchaseToken: voided.purchaseToken,
        // productType 1: a subscription; 2: a one-time product, found by its saved row.
        productId: voided.productType === 1 ? GOOGLE_SUBSCRIPTION_ID : null,
        checkVoided: true,
      },
    });
  }
  return ok({ kind: 'ignore' });
}

export class GoogleNoticeReader implements NoticeReader {
  readonly store = 'google' as const;

  constructor(
    private readonly packageName: string,
    private readonly push: PushCheck,
    private readonly keys: KeySource,
    private readonly nowMs: () => number,
  ) {}

  async read(req: Request) {
    const verified = await verifyPushToken(req.headers.get('Authorization'), this.push, this.keys, this.nowMs());
    if (!verified.ok) return verified;
    const read = await readJsonBody(req);
    if (!read.ok) return err('invalid' as const);
    const push = PushBody.safeParse(read.value);
    if (!push.success) return err('invalid' as const);
    let decoded: unknown;
    try {
      decoded = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(push.data.message.data), (c) => c.charCodeAt(0))));
    } catch {
      return err('invalid' as const);
    }
    const hint = hintFromNotification(decoded, this.packageName);
    if (hint.ok && hint.value.kind === 'lookup' && push.data.message.messageId) {
      hint.value.eventId = push.data.message.messageId;
    }
    return hint;
  }
}
