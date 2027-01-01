import { Buffer } from 'node:buffer';

import {
  APIException,
  AppleEnvironment,
  AppStoreServerAPIClient,
  SignedDataVerifier,
} from '../deps.ts';
import { appleRootCertificates } from './apple_root.ts';
import {
  AppleNoticeReader,
  AppStore,
  type AppleApi,
  type AppleEnv,
  type AppleVerifier,
  type AppleVerifiers,
} from './apple.ts';
import { GoogleNoticeReader, GooglePlayStore } from './google.ts';
import { accessTokens, googleKeys, parseServiceAccount, type Fetch } from './google_auth.ts';
import type { NoticeReader, PurchaseStore } from './types.ts';

/* D92: the real stores, built from the Edge Function secrets (docs/runbooks/support-setup.md,
   section 5). A store whose secrets are missing is null: it answers "not available" and the other
   keeps working. Secrets are read here only and never logged. */

export type StoreSide = { store: PurchaseStore; notices: NoticeReader };
export type SupportStores = { google: StoreSide | null; apple: StoreSide | null };
export type Env = (name: string) => string | undefined;

export function googleFromEnv(env: Env, fetchFn: Fetch, nowMs: () => number): StoreSide | null {
  const packageName = env('GOOGLE_PLAY_PACKAGE_NAME');
  const json = env('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
  const pushAccount = env('GOOGLE_RTDN_PUSH_SERVICE_ACCOUNT');
  const audience = env('GOOGLE_RTDN_AUDIENCE');
  if (!packageName || !json || !pushAccount || !audience) return null;
  const account = parseServiceAccount(json);
  if (!account) return null;
  return {
    store: new GooglePlayStore(packageName, accessTokens(account, fetchFn, nowMs), fetchFn, nowMs),
    notices: new GoogleNoticeReader(
      packageName,
      { audience, serviceAccount: pushAccount },
      googleKeys(fetchFn, nowMs),
      nowMs,
    ),
  };
}

/** What production code trusts for Apple's signed data: Apple Root CA G3 only, with online
    revocation checks. Never anything else (apple.test.ts checks it). */
export function productionAppleTrust(): { roots: Uint8Array[]; onlineChecks: true } {
  return { roots: appleRootCertificates(), onlineChecks: true };
}

/** A verifier for one environment, checking the bundle ID, the environment and (production) the
    app's Apple ID. Production code passes only productionAppleTrust(). */
export function signedDataVerifier(
  environment: AppleEnv,
  bundleId: string,
  appAppleId: number,
  trust: { roots: Uint8Array[]; onlineChecks: boolean },
): AppleVerifier {
  const { roots, onlineChecks } = trust;
  const v = new SignedDataVerifier(
    roots.map((r) => Buffer.from(r)),
    onlineChecks,
    environment === 'Production' ? AppleEnvironment.PRODUCTION : AppleEnvironment.SANDBOX,
    bundleId,
    environment === 'Production' ? appAppleId : undefined,
  );
  return {
    transaction: async (signed) => {
      const t = await v.verifyAndDecodeTransaction(signed);
      return {
        transactionId: t.transactionId,
        originalTransactionId: t.originalTransactionId,
        subscriptionGroupIdentifier: t.subscriptionGroupIdentifier,
        productId: t.productId,
        type: t.type,
        purchaseDate: t.purchaseDate,
        expiresDate: t.expiresDate,
        revocationDate: t.revocationDate,
        isUpgraded: t.isUpgraded,
        appAccountToken: t.appAccountToken,
      };
    },
    renewal: async (signed) => {
      const r = await v.verifyAndDecodeRenewalInfo(signed);
      return { originalTransactionId: r.originalTransactionId, autoRenewProductId: r.autoRenewProductId,
        autoRenewStatus: r.autoRenewStatus, gracePeriodExpiresDate: r.gracePeriodExpiresDate };
    },
    notification: async (signed) => {
      const n = await v.verifyAndDecodeNotification(signed);
      return {
        notificationType: n.notificationType,
        notificationUUID: n.notificationUUID,
        data: { environment: n.data?.environment, signedTransactionInfo: n.data?.signedTransactionInfo },
      };
    },
  };
}

export function appleVerifiers(bundleId: string, appAppleId: number): AppleVerifiers {
  return {
    Production: signedDataVerifier('Production', bundleId, appAppleId, productionAppleTrust()),
    Sandbox: signedDataVerifier('Sandbox', bundleId, appAppleId, productionAppleTrust()),
  };
}

function appleApi(key: string, keyId: string, issuerId: string, bundleId: string): AppleApi {
  const clients = {
    Production: new AppStoreServerAPIClient(key, keyId, issuerId, bundleId, AppleEnvironment.PRODUCTION),
    Sandbox: new AppStoreServerAPIClient(key, keyId, issuerId, bundleId, AppleEnvironment.SANDBOX),
  };
  const notFound = (e: unknown) => e instanceof APIException && e.httpStatusCode === 404;
  return {
    // Production first, then the sandbox (which includes App Review), as Apple recommends.
    async transactionInfo(transactionId, expected) {
      for (const environment of ['Production', 'Sandbox'] as const) {
        if (expected && expected !== environment) continue;
        try {
          const res = await clients[environment].getTransactionInfo(transactionId);
          if (res.signedTransactionInfo) return { signed: res.signedTransactionInfo, environment };
        } catch (e) {
          if (!notFound(e)) throw e;
        }
      }
      return null;
    },
    async subscriptionStatus(originalTransactionId, environment) {
      let res;
      try {
        res = await clients[environment].getAllSubscriptionStatuses(originalTransactionId);
      } catch (e) {
        if (notFound(e)) return null;
        throw e;
      }
      for (const group of res.data ?? []) {
        for (const item of group.lastTransactions ?? []) {
          if (
            item.originalTransactionId === originalTransactionId &&
            typeof item.status === 'number' &&
            item.signedTransactionInfo &&
            item.signedRenewalInfo
          ) {
            return {
              status: item.status,
              groupId: group.subscriptionGroupIdentifier,
              signedTransaction: item.signedTransactionInfo,
              signedRenewal: item.signedRenewalInfo,
            };
          }
        }
      }
      return null;
    },
  };
}

export function appleFromEnv(env: Env): StoreSide | null {
  const bundleId = env('APPLE_BUNDLE_ID');
  const appAppleId = Number(env('APPLE_APP_APPLE_ID'));
  const issuerId = env('APPLE_IAP_ISSUER_ID');
  const keyId = env('APPLE_IAP_KEY_ID');
  const key = env('APPLE_IAP_PRIVATE_KEY');
  if (!bundleId || !Number.isInteger(appAppleId) || appAppleId <= 0 || !issuerId || !keyId || !key) {
    return null;
  }
  const verifiers = appleVerifiers(bundleId, appAppleId);
  return {
    store: new AppStore(appleApi(key, keyId, issuerId, bundleId), verifiers),
    notices: new AppleNoticeReader(verifiers),
  };
}

export function storesFromEnv(env: Env, fetchFn: Fetch, nowMs: () => number): SupportStores {
  return { google: googleFromEnv(env, fetchFn, nowMs), apple: appleFromEnv(env) };
}
