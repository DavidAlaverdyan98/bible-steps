import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';

import { AppStore, hintFromSignedPayload, type AppleApi, type AppleEnv } from './apple.ts';
import { APPLE_ROOT_CA_G3_SHA256 } from './apple_root.ts';
import { appleVerifiers, productionAppleTrust } from './live.ts';
import { APP_APPLE_ID, BUNDLE_ID, signJws, TEST_ROOT_DER, testVerifiers } from './testdata/apple_signer.ts';

/* D92, App Store: signed data checked with Apple's own library, mapped to our shape. Uses the test
   chain in testdata/ (tests only). */

const DAY = 86_400_000;
const T0 = Date.now() - 2 * DAY;
const USER = '11111111-1111-4111-8111-111111111111';

const hex = async (bytes: Uint8Array<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

function transaction(over: Record<string, unknown> = {}, environment: AppleEnv = 'Production') {
  return {
    transactionId: '2000000000000002',
    originalTransactionId: '2000000000000001',
    bundleId: BUNDLE_ID,
    productId: 'supporter.monthly.5',
    type: 'Auto-Renewable Subscription',
    purchaseDate: T0,
    expiresDate: T0 + 31 * DAY,
    appAccountToken: USER,
    environment,
    signedDate: Date.now(),
    inAppOwnershipType: 'PURCHASED',
    ...over,
  };
}

function fakeApi(opts: {
  tx: Record<string, unknown>;
  latest?: Record<string, unknown>;
  status?: number;
  renewal?: Record<string, unknown>;
  environment?: AppleEnv;
}): AppleApi {
  const environment = opts.environment ?? 'Production';
  return {
    transactionInfo: async (id) =>
      id === opts.tx.transactionId ? { signed: await signJws(opts.tx), environment } : null,
    subscriptionStatus: async () => ({
      groupId: opts.tx.subscriptionGroupIdentifier as string | undefined,
      status: opts.status ?? 1,
      signedTransaction: await signJws(opts.latest ?? opts.tx),
      signedRenewal: await signJws({
        originalTransactionId: opts.tx.originalTransactionId,
        autoRenewStatus: 1,
        environment,
        signedDate: Date.now(),
        ...opts.renewal,
      }),
    }),
  };
}

const lookup = (api: AppleApi, transactionId = '2000000000000002') =>
  new AppStore(api, testVerifiers()).lookup({ store: 'apple', transactionId });

Deno.test('D92: production code trusts only Apple Root CA G3, with online checks on', async () => {
  const trust = productionAppleTrust();
  assertEquals(trust.onlineChecks, true);
  assertEquals(trust.roots.length, 1);
  assertEquals(await hex(trust.roots[0] as Uint8Array<ArrayBuffer>), APPLE_ROOT_CA_G3_SHA256);
  assert((await hex(TEST_ROOT_DER)) !== APPLE_ROOT_CA_G3_SHA256);
});

Deno.test('D92: a notice signed with the test chain is refused by the production verifiers', async () => {
  const signed = await signJws({
    notificationType: 'DID_RENEW',
    notificationUUID: crypto.randomUUID(),
    signedDate: Date.now(),
    data: { bundleId: BUNDLE_ID, appAppleId: APP_APPLE_ID, environment: 'Production', signedTransactionInfo: 'x' },
  });
  const hint = await hintFromSignedPayload(signed, appleVerifiers(BUNDLE_ID, APP_APPLE_ID));
  assertEquals(hint, { ok: false, error: 'forged' });
});

Deno.test('D92: no production file reads the test certificates', async () => {
  const root = new URL('../../', import.meta.url);
  const offenders: string[] = [];
  async function walk(dir: URL) {
    for await (const e of Deno.readDir(dir)) {
      const url = new URL(e.name + (e.isDirectory ? '/' : ''), dir);
      if (e.isDirectory) {
        if (e.name !== 'testdata') await walk(url);
      } else if (e.name.endsWith('.ts') && !/(_test|\.test)\.ts$/.test(e.name) && !e.name.includes('test_')) {
        if (/(from|import)\s*\(?\s*['"][^'"]*testdata\//.test(await Deno.readTextFile(url))) offenders.push(url.pathname);
      }
    }
  }
  await walk(root);
  assertEquals(offenders, []);
});

Deno.test('D92 Apple: a real subscription purchase', async () => {
  const found = await lookup(fakeApi({ tx: transaction() }));
  assert(found.ok);
  assertEquals(found.value.storePurchaseId, '2000000000000001');
  assertEquals(found.value.status, 'active');
  assertEquals(found.value.planId, 'supporter.monthly.5');
  assertEquals(found.value.accountId, USER);
  assertEquals(found.value.isTest, false);
  assertEquals(found.value.period, {
    start: new Date(T0).toISOString(),
    end: new Date(T0 + 31 * DAY).toISOString(),
    exact: true,
  });
});

Deno.test('D92 Apple: a purchase Apple doesn\'t know is not found', async () => {
  assertEquals(await lookup(fakeApi({ tx: transaction() }), '999'), { ok: false, error: 'not_found' });
});

Deno.test('D92 Apple: a sandbox purchase (including App Review) is a test purchase', async () => {
  const found = await lookup(fakeApi({ tx: transaction({}, 'Sandbox'), environment: 'Sandbox' }));
  assert(found.ok);
  assertEquals(found.value.isTest, true);
});

Deno.test('D92 Apple: signed data for another app is refused', async () => {
  const found = await lookup(fakeApi({ tx: transaction({ bundleId: 'com.other.app' }) }));
  assertEquals(found, { ok: false, error: 'unavailable' });
});

Deno.test('D92 Apple: cancellation, failed payment, refund and an upgrade', async () => {
  const cancelled = await lookup(fakeApi({ tx: transaction(), renewal: { autoRenewStatus: 0 } }));
  assert(cancelled.ok);
  assertEquals(cancelled.value.status, 'cancelled');

  const grace = T0 + 40 * DAY;
  const failed = await lookup(fakeApi({ tx: transaction(), status: 4, renewal: { gracePeriodExpiresDate: grace } }));
  assert(failed.ok);
  assertEquals(failed.value.status, 'grace_period');
  assertEquals(failed.value.paidUntil, new Date(grace).toISOString());
  const retry = await lookup(fakeApi({ tx: transaction(), status: 3 }));
  assert(retry.ok);
  assertEquals(retry.value.status, 'on_hold');

  const refunded = await lookup(fakeApi({ tx: transaction(), latest: transaction({ revocationDate: Date.now(), revocationReason: 0 }), status: 5 }));
  assert(refunded.ok);
  assertEquals(refunded.value.status, 'refunded');

  // An upgrade: the latest transaction is the new product, starting now.
  const now = Date.now();
  const upgraded = await lookup(fakeApi({
    tx: transaction(),
    latest: transaction({ transactionId: '2000000000000003', productId: 'supporter.monthly.50', purchaseDate: now, expiresDate: now + 31 * DAY }),
  }));
  assert(upgraded.ok);
  assertEquals(upgraded.value.status, 'active');
  assertEquals(upgraded.value.planId, 'supporter.monthly.50');
  assertEquals(upgraded.value.storePurchaseId, '2000000000000001');
  assertEquals(upgraded.value.period?.start, new Date(now).toISOString());
});

Deno.test('D92 Apple: a one-time gift, and its refund', async () => {
  const gift = transaction({ productId: 'gift_30', type: 'Consumable', expiresDate: undefined });
  const found = await lookup(fakeApi({ tx: gift }));
  assert(found.ok);
  assertEquals([found.value.kind, found.value.status, found.value.storePurchaseId], ['once', 'active', '2000000000000002']);
  const refunded = await lookup(fakeApi({ tx: { ...gift, revocationDate: Date.now() } }));
  assert(refunded.ok);
  assertEquals(refunded.value.status, 'refunded');
});

Deno.test('D92 Apple: something we don\'t sell is refused', async () => {
  const found = await lookup(fakeApi({ tx: transaction({ productId: 'coins.100' }) }));
  assertEquals(found, { ok: false, error: 'unknown_product' });
});

const notice = (type: string, over: Record<string, unknown> = {}) => async () =>
  signJws({
    notificationType: type,
    notificationUUID: crypto.randomUUID(),
    signedDate: Date.now(),
    data: {
      bundleId: BUNDLE_ID,
      appAppleId: APP_APPLE_ID,
      environment: 'Production',
      signedTransactionInfo: await signJws(transaction()),
      ...over,
    },
  });

Deno.test('D92 Apple notice: a real notice names the transaction to look up again', async () => {
  for (const type of ['SUBSCRIBED', 'DID_RENEW', 'DID_CHANGE_RENEWAL_PREF', 'DID_CHANGE_RENEWAL_STATUS', 'DID_FAIL_TO_RENEW', 'EXPIRED', 'REFUND']) {
    const hint = await hintFromSignedPayload(await notice(type)(), testVerifiers());
    assertEquals(hint, { ok: true, value: { kind: 'lookup', proof: { store: 'apple', transactionId: '2000000000000002' } } }, type);
  }
});

Deno.test('D92 Apple notice: a forged notice is refused', async () => {
  const real = await notice('DID_RENEW')();
  const [h, , s] = real.split('.');
  const body = btoa(JSON.stringify({ notificationType: 'REFUND', data: { bundleId: BUNDLE_ID, environment: 'Production' } }))
    .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  assertEquals(await hintFromSignedPayload(`${h}.${body}.${s}`, testVerifiers()), { ok: false, error: 'forged' });
  assertEquals(await hintFromSignedPayload('not.a.jws', testVerifiers()), { ok: false, error: 'invalid' });
  // Signed correctly but for another app, or without the app's Apple ID in production.
  assertEquals(await hintFromSignedPayload(await notice('DID_RENEW', { bundleId: 'com.other' })(), testVerifiers()), { ok: false, error: 'forged' });
  assertEquals(await hintFromSignedPayload(await notice('DID_RENEW', { appAppleId: 1 })(), testVerifiers()), { ok: false, error: 'forged' });
});

Deno.test('D92 Apple notice: a TEST notice changes nothing', async () => {
  const hint = await hintFromSignedPayload(await notice('TEST', { signedTransactionInfo: undefined })(), testVerifiers());
  assertEquals(hint, { ok: true, value: { kind: 'ignore' } });
});

Deno.test('D108 Apple: signed sandbox Heroes change, grace and refund stay apart from Support', async () => {
  const tx = transaction({ productId: 'bibleheroes.monthly', subscriptionGroupIdentifier: '1234' }, 'Sandbox');
  const latest = { ...tx, productId: 'bibleheroes.yearly', transactionId: '2000000000000003' };
  const env = { tx, latest, environment: 'Sandbox' as const };
  const grace = T0 + 33 * DAY;
  const changed = await lookup(fakeApi({ ...env, status: 4, renewal: { gracePeriodExpiresDate: grace } }));
  assert(changed.ok && changed.value.kind === 'heroes');
  const p = changed.value;
  assertEquals([p.planId, p.isTest, p.accountId, p.orderId], ['yearly', true, null, latest.transactionId]);
  assertEquals([p.paidUntil, p.graceUntil], [new Date(tx.expiresDate).toISOString(), new Date(grace).toISOString()]);
  const refund = await lookup(fakeApi({ ...env, status: 5 }));
  assert(refund.ok && refund.value.status === 'refunded');
  for (const bad of [
    { latest: { ...latest, productId: 'supporter.monthly.5' } },
    { latest: { ...latest, subscriptionGroupIdentifier: '4321' } },
    { latest: { ...latest, originalTransactionId: '123' } },
    { renewal: { originalTransactionId: '123' } },
  ]) {
    assertEquals(await lookup(fakeApi({ ...env, ...bad })), { ok: false, error: 'unknown_product' });
  }
  const wrong = await new AppStore(fakeApi(env), testVerifiers()).lookup({
    store: 'apple', transactionId: tx.transactionId, environment: 'Production',
  });
  assert(!wrong.ok);
});

Deno.test('D108 Apple: a guest\'s signed transaction is checked before its ID is used', async () => {
  const tx = transaction({ productId: 'bibleheroes.monthly', subscriptionGroupIdentifier: '1234' }, 'Sandbox');
  const api = fakeApi({ tx, environment: 'Sandbox' });
  const store = new AppStore(api, testVerifiers());
  const signed = await signJws(tx);
  const good = await store.lookup({ store: 'apple', signedTransaction: signed });
  assert(good.ok && good.value.kind === 'heroes');
  assertEquals(await store.identify({ store: 'apple', signedTransaction: signed }), tx.originalTransactionId);
  // A changed payload (another transaction ID) with the old signature is refused.
  const [head, , signature] = signed.split('.');
  const payload = btoa(JSON.stringify({ ...tx, transactionId: '2000000000000009' }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const changed = `${head}.${payload}.${signature}`;
  assertEquals(await store.lookup({ store: 'apple', signedTransaction: changed }), { ok: false, error: 'not_found' });
  assertEquals(await store.identify({ store: 'apple', signedTransaction: changed }), null);
  assertEquals(await store.lookup({ store: 'apple', signedTransaction: 'not.a.jws' }), { ok: false, error: 'not_found' });
});
