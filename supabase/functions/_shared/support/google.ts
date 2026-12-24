import { z } from '../deps.ts';
import { err, ok, type Result } from '../domain/result.ts';
import { readJsonBody } from '../http.ts';
import {
  classifyProduct,
  GOOGLE_SUBSCRIPTION_ID,
  googleGiftStatus,
  googleSubscriptionStatus,
  type StorePurchase,
} from '../domain/supportPurchase.ts';
import { verifyPushToken, type Fetch, type KeySource, type PushCheck } from './google_auth.ts';
import type { Lookup, NoticeHint, NoticeReader, Proof, PurchaseStore } from './types.ts';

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
export function fromSubscription(token: string, raw: unknown): Result<StorePurchase, 'unknown_product'> {
  const s = SubscriptionV2.parse(raw);
  const item = s.lineItems[0];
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
    const isSubscription = proof.productId === GOOGLE_SUBSCRIPTION_ID;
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
    const raw: unknown = await res.json();
    let parsed: Result<StorePurchase, 'unknown_product'>;
    try {
      parsed = isSubscription
        ? fromSubscription(proof.purchaseToken, raw)
        : fromProduct(proof.purchaseToken, proof.productId, raw);
    } catch {
      return err('unavailable');
    }
    if (!parsed.ok) return parsed;
    if (proof.checkVoided && parsed.value.status !== 'refunded') {
      const voided = await this.isVoided(proof.purchaseToken, isSubscription);
      if (voided === null) return err('unavailable');
      if (voided) return ok({ ...parsed.value, status: 'refunded', needsAcknowledge: false, needsConsume: false });
    }
    return parsed;
  }

  /** Whether Google lists this purchase as refunded or revoked in the last 30 days (null: unknown). */
  private async isVoided(purchaseToken: string, subscription: boolean): Promise<boolean | null> {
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
        voidedPurchases?: { purchaseToken?: string }[];
        tokenPagination?: { nextPageToken?: string };
      };
      if (body.voidedPurchases?.some((v) => v.purchaseToken === purchaseToken)) return true;
      pageToken = body.tokenPagination?.nextPageToken;
      if (!pageToken) return false;
    }
    return false;
  }

  async confirm(p: StorePurchase): Promise<void> {
    const token = encodeURIComponent(p.storePurchaseId);
    let path: string | null = null;
    if (p.kind === 'monthly' && p.needsAcknowledge) {
      path = `purchases/subscriptions/${GOOGLE_SUBSCRIPTION_ID}/tokens/${token}:acknowledge`;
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
  message: z.object({ data: z.string().max(20_000) }).passthrough(),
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
    return hintFromNotification(decoded, this.packageName);
  }
}
