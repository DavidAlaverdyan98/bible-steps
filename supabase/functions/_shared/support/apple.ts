import { err, ok, type Result } from '../domain/result.ts';
import { heroesPlan } from '../domain/heroesBilling.ts';
import { readJsonBody } from '../http.ts';
import {
  appleSubscriptionStatus,
  classifyProduct,
} from '../domain/supportPurchase.ts';
import { base64UrlDecode } from './google_auth.ts';
import type { Lookup, NoticeHint, NoticeReader, Proof, PurchaseStore } from './types.ts';

/* D92, App Store: the App Store Server API and App Store Server Notifications V2. Every signed
   item is checked by Apple's own library (deps.ts) against Apple Root CA G3, the bundle ID, the
   app's Apple ID (production) and the environment.
   https://developer.apple.com/documentation/appstoreserverapi
   https://developer.apple.com/documentation/appstoreservernotifications */

export type AppleEnv = 'Production' | 'Sandbox';

/** The decoded fields we use (JWSTransactionDecodedPayload). Dates are milliseconds. */
export type AppleTransaction = {
  subscriptionGroupIdentifier?: string;
  transactionId?: string;
  originalTransactionId?: string;
  productId?: string;
  type?: string;
  purchaseDate?: number;
  expiresDate?: number;
  revocationDate?: number;
  isUpgraded?: boolean;
  appAccountToken?: string;
};

/** The decoded fields we use (JWSRenewalInfoDecodedPayload). */
export type AppleRenewal = { originalTransactionId?: string; autoRenewProductId?: string; autoRenewStatus?: number; gracePeriodExpiresDate?: number };

export type AppleNotification = {
  notificationUUID?: string;
  notificationType?: string;
  data?: { environment?: string; signedTransactionInfo?: string };
};

/** Checks Apple's signed data for one environment (Apple's SignedDataVerifier). */
export interface AppleVerifier {
  transaction(signed: string): Promise<AppleTransaction>;
  renewal(signed: string): Promise<AppleRenewal>;
  notification(signed: string): Promise<AppleNotification>;
}

/** The App Store Server API calls we make; null means Apple doesn't know the transaction. */
export interface AppleApi {
  transactionInfo(transactionId: string, expected?: AppleEnv): Promise<{ signed: string; environment: AppleEnv } | null>;
  subscriptionStatus(
    originalTransactionId: string,
    environment: AppleEnv,
  ): Promise<{ status: number; groupId?: string; signedTransaction: string; signedRenewal: string } | null>;
}

export type AppleVerifiers = Record<AppleEnv, AppleVerifier>;

const iso = (ms: number | undefined): string | null =>
  typeof ms === 'number' ? new Date(ms).toISOString() : null;

export class AppStore implements PurchaseStore {
  readonly store = 'apple' as const;

  constructor(
    private readonly api: AppleApi,
    private readonly verifiers: AppleVerifiers,
  ) {}

  async lookup(proof: Proof): Promise<Lookup> {
    if (proof.store !== 'apple') return err('not_found');
    try {
      const transactionId = proof.signedTransaction
        ? await this.signedTransactionId(proof.signedTransaction)
        : proof.transactionId;
      if (!transactionId) return err('not_found');
      const info = await this.api.transactionInfo(transactionId, proof.environment);
      if (!info || (proof.environment && proof.environment !== info.environment)) return err('not_found');
      const verifier = this.verifiers[info.environment];
      const tx = await verifier.transaction(info.signed);
      const product = tx.productId ? classifyProduct('apple', tx.productId, null) : null;
      const heroes = tx.productId && heroesPlan('apple', tx.productId, null);
      if ((!product && !heroes) || !tx.transactionId || tx.transactionId !== transactionId ||
        !tx.originalTransactionId) return err('unknown_product');
      const isTest = info.environment === 'Sandbox';

      if (product?.kind === 'once') {
        return ok({
          store: 'apple',
          storePurchaseId: tx.transactionId,
          orderId: tx.transactionId,
          accountId: tx.appAccountToken ?? null,
          isTest,
          kind: 'once',
          productId: product.productId,
          planId: null,
          status: tx.revocationDate !== undefined ? 'refunded' : 'active',
          paidUntil: null,
          period: null,
          replacesStorePurchaseId: null,
          needsAcknowledge: false,
          needsConsume: false,
        });
      }

      const current = await this.api.subscriptionStatus(tx.originalTransactionId, info.environment);
      if (current === null) return err('not_found');
      const latest = await verifier.transaction(current.signedTransaction);
      const renewal = await verifier.renewal(current.signedRenewal);
      const latestProduct = latest.productId ? classifyProduct('apple', latest.productId, null) : null;
      if (latest.originalTransactionId !== tx.originalTransactionId ||
          renewal.originalTransactionId !== tx.originalTransactionId) return err('unknown_product');
      const status = appleSubscriptionStatus({
        status: current.status,
        autoRenew: renewal.autoRenewStatus === 1,
        revoked: latest.revocationDate !== undefined,
        upgraded: latest.isUpgraded === true,
      });
      const start = iso(latest.purchaseDate);
      const end = iso(latest.expiresDate);
      if (heroes) {
        const plan = latest.productId && heroesPlan('apple', latest.productId, null);
        if (!plan || !latest.productId || !latest.transactionId || !start || !end ||
          !current.groupId || current.groupId !== tx.subscriptionGroupIdentifier ||
          current.groupId !== latest.subscriptionGroupIdentifier ||
          tx.type !== 'Auto-Renewable Subscription' || latest.type !== tx.type) return err('unknown_product');
        return ok({
          store: 'apple', kind: 'heroes', productId: latest.productId, planId: plan,
          storePurchaseId: tx.originalTransactionId, orderId: latest.transactionId,
          // Apple changes plans within the original identity. Only Play replaces tokens.
          accountId: null, isTest, status: status === 'replaced' ? 'expired' : status,
          revokedAt: iso(latest.revocationDate),
          renews: renewal.autoRenewStatus === 1,
          renewalPlan: renewal.autoRenewStatus === 1 && renewal.autoRenewProductId
            ? heroesPlan('apple', renewal.autoRenewProductId, null) : null,
          paidUntil: end, graceUntil: status === 'grace_period' ? iso(renewal.gracePeriodExpiresDate) : null,
          period: { start, end, exact: true }, replacesStorePurchaseId: null,
          needsAcknowledge: false, needsConsume: false,
        });
      }
      if (!latestProduct || latestProduct.kind !== 'monthly') return err('unknown_product');
      return ok({
        store: 'apple',
        storePurchaseId: tx.originalTransactionId,
        orderId: latest.transactionId ?? null,
        accountId: latest.appAccountToken ?? tx.appAccountToken ?? null,
        isTest,
        kind: 'monthly',
        productId: latestProduct.productId,
        planId: latestProduct.planId,
        status,
        paidUntil: status === 'grace_period' ? (iso(renewal.gracePeriodExpiresDate) ?? end) : end,
        period: start && end ? { start, end, exact: true } : null,
        replacesStorePurchaseId: null,
        needsAcknowledge: false,
        needsConsume: false,
      });
    } catch {
      // A network failure or signed data that didn't verify: never save, try again later.
      return err('unavailable');
    }
  }

  /** D108: a guest's signed transaction, checked by Apple's library before its ID is trusted.
      Null when it doesn't verify; the store is then asked for the current state by that ID. */
  private async signedTransactionId(signed: string): Promise<string | null> {
    if (signed.length > 20_000) return null;
    const env = transactionEnvironment(signed);
    if (!env) return null;
    try {
      const tx = await this.verifiers[env].transaction(signed);
      return tx.transactionId && /^[0-9]{1,30}$/.test(tx.transactionId) ? tx.transactionId : null;
    } catch {
      return null;
    }
  }

  /** D108: the saved purchase ID (original transaction) a guest's signed transaction names. */
  async identify(proof: Proof): Promise<string | null> {
    if (proof.store !== 'apple' || !proof.signedTransaction) return null;
    const env = transactionEnvironment(proof.signedTransaction);
    if (!env || proof.signedTransaction.length > 20_000) return null;
    try {
      const tx = await this.verifiers[env].transaction(proof.signedTransaction);
      return tx.originalTransactionId ?? null;
    } catch {
      return null;
    }
  }

  /** Apple needs nothing from the server: the app finishes the transaction. */
  async confirm(): Promise<void> {}
}

/** The notice's environment, read before checking so the right verifier checks it. */
function claimedEnvironment(signedPayload: string): AppleEnv | null {
  const part = signedPayload.split('.')[1];
  if (!part) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(part))) as AppleNotification;
    const env = payload.data?.environment;
    return env === 'Production' || env === 'Sandbox' ? env : null;
  } catch {
    return null;
  }
}

/** A signed transaction's environment, read before checking so the right verifier checks it. */
function transactionEnvironment(signed: string): AppleEnv | null {
  const part = signed.split('.')[1];
  if (!part) return null;
  try {
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(part))) as {
      environment?: unknown;
    };
    return payload.environment === 'Production' || payload.environment === 'Sandbox'
      ? payload.environment
      : null;
  } catch {
    return null;
  }
}

/** What an Apple notice asks us to look up, once its signature chain checked out. */
export async function hintFromSignedPayload(
  signedPayload: string,
  verifiers: AppleVerifiers,
): Promise<Result<NoticeHint, 'forged' | 'invalid'>> {
  const env = claimedEnvironment(signedPayload);
  if (env === null) return err('invalid');
  const verifier = verifiers[env];
  let notice: AppleNotification;
  try {
    notice = await verifier.notification(signedPayload);
  } catch {
    return err('forged');
  }
  if (notice.notificationType === 'TEST' || !notice.data?.signedTransactionInfo) return ok({ kind: 'ignore' });
  try {
    const tx = await verifier.transaction(notice.data.signedTransactionInfo);
    if (!tx.transactionId) return ok({ kind: 'ignore' });
    if (tx.productId && heroesPlan('apple', tx.productId, null)) {
      return ok({ kind: 'lookup', eventId: notice.notificationUUID,
        proof: { store: 'apple', transactionId: tx.transactionId, environment: env } });
    }
    return ok({ kind: 'lookup', proof: { store: 'apple', transactionId: tx.transactionId } });
  } catch {
    return err('forged');
  }
}

export class AppleNoticeReader implements NoticeReader {
  readonly store = 'apple' as const;

  constructor(private readonly verifiers: AppleVerifiers) {}

  async read(req: Request): Promise<Result<NoticeHint, 'forged' | 'invalid'>> {
    const read = await readJsonBody(req);
    if (!read.ok) return err('invalid');
    const body = read.value;
    const signed = (body as { signedPayload?: unknown } | null)?.signedPayload;
    if (typeof signed !== 'string' || signed.length > 100_000) return err('invalid');
    return hintFromSignedPayload(signed, this.verifiers);
  }
}
