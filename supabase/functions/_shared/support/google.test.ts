import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';

import { fromProduct, fromSubscription, GoogleNoticeReader, GooglePlayStore, hintFromNotification } from './google.ts';
import { base64UrlEncode, verifyPushToken, type Jwk } from './google_auth.ts';

/* D92, Google Play: answers mapped to our shape, the API paths we call, and the Pub/Sub token
   check, with fakes for Google's servers. */

const PKG = 'am.david.biblesteps';
const USER = '11111111-1111-4111-8111-111111111111';
const PUSH = { audience: 'https://x.supabase.co/functions/v1/support-google-notify', serviceAccount: 'play-rtdn-push@p.iam.gserviceaccount.com' };

const subscription = (over: Record<string, unknown> = {}) => ({
  startTime: '2027-01-01T09:00:00Z',
  subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
  latestOrderId: 'GPA.1234-5678-9012-34567',
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
  externalAccountIdentifiers: { obfuscatedExternalAccountId: USER },
  lineItems: [{ productId: 'supporter', expiryTime: '2027-02-01T09:00:00Z', offerDetails: { basePlanId: 'monthly-10' } }],
  ...over,
});

Deno.test('D92 Google: a real subscription purchase', () => {
  const p = fromSubscription('tok-1', subscription());
  assert(p.ok);
  assertEquals(p.value, {
    store: 'google',
    storePurchaseId: 'tok-1',
    orderId: 'GPA.1234-5678-9012-34567',
    accountId: USER,
    isTest: false,
    kind: 'monthly',
    productId: 'supporter',
    planId: 'monthly-10',
    status: 'active',
    paidUntil: '2027-02-01T09:00:00Z',
    period: { start: '2027-01-01T09:00:00Z', end: '2027-02-01T09:00:00Z', exact: false },
    replacesStorePurchaseId: null,
    needsAcknowledge: true,
    needsConsume: false,
  });
});

Deno.test('D92 Google: test purchases, plan changes, pending, and states', () => {
  const test = fromSubscription('t', subscription({ testPurchase: {} }));
  assert(test.ok && test.value.isTest);
  const change = fromSubscription('t2', subscription({ linkedPurchaseToken: 'tok-1' }));
  assert(change.ok && change.value.replacesStorePurchaseId === 'tok-1');
  const pending = fromSubscription('t3', subscription({ subscriptionState: 'SUBSCRIPTION_STATE_PENDING' }));
  assert(pending.ok);
  assertEquals([pending.value.status, pending.value.paidUntil, pending.value.needsAcknowledge], ['pending', null, false]);
  const cancelled = fromSubscription('t4', subscription({ subscriptionState: 'SUBSCRIPTION_STATE_CANCELED' }));
  assert(cancelled.ok && cancelled.value.status === 'cancelled');
  assertEquals(fromSubscription('t5', subscription({ lineItems: [{ productId: 'supporter', offerDetails: { basePlanId: 'yearly' } }] })), {
    ok: false,
    error: 'unknown_product',
  });
});

Deno.test('D92 Google: a gift is consumed once paid; a license tester\'s gift is a test', () => {
  const gift = fromProduct('g1', 'gift_50', { purchaseState: 0, consumptionState: 0, purchaseType: 0, orderId: 'GPA.9', obfuscatedExternalAccountId: USER });
  assert(gift.ok);
  assertEquals([gift.value.kind, gift.value.status, gift.value.needsConsume, gift.value.isTest], ['once', 'active', true, true]);
  const pending = fromProduct('g2', 'gift_50', { purchaseState: 2, consumptionState: 0 });
  assert(pending.ok && pending.value.status === 'pending' && !pending.value.needsConsume);
  const refunded = fromProduct('g3', 'gift_50', { purchaseState: 1 });
  assert(refunded.ok && refunded.value.status === 'refunded');
  assertEquals(fromProduct('g4', 'supporter', {}), { ok: false, error: 'unknown_product' });
});

function fakeGoogle(routes: Record<string, { status: number; body?: unknown }>) {
  const calls: string[] = [];
  const fetchFn = (url: string, init?: RequestInit) => {
    const path = url.replace(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PKG}/`, '');
    calls.push(`${init?.method ?? 'GET'} ${path.replace(/\?.*$/, '')}`);
    const route = routes[path.replace(/\?.*$/, '')];
    return Promise.resolve(
      new Response(route?.body === undefined ? null : JSON.stringify(route.body), { status: route?.status ?? 404 }),
    );
  };
  const store = new GooglePlayStore(PKG, () => Promise.resolve('access'), fetchFn, Date.now);
  return { store, calls };
}

Deno.test('D92 Google: lookups ask Google; unknown purchases and outages are told apart', async () => {
  const { store, calls } = fakeGoogle({
    'purchases/subscriptionsv2/tokens/tok-1': { status: 200, body: subscription() },
    'purchases/products/gift_10/tokens/g-1': { status: 200, body: { purchaseState: 0, consumptionState: 0 } },
    'purchases/subscriptionsv2/tokens/broken': { status: 500 },
  });
  const sub = await store.lookup({ store: 'google', purchaseToken: 'tok-1', productId: 'supporter' });
  assert(sub.ok && sub.value.planId === 'monthly-10');
  const gift = await store.lookup({ store: 'google', purchaseToken: 'g-1', productId: 'gift_10' });
  assert(gift.ok && gift.value.kind === 'once');
  assertEquals(await store.lookup({ store: 'google', purchaseToken: 'fake', productId: 'supporter' }), { ok: false, error: 'not_found' });
  assertEquals(await store.lookup({ store: 'google', purchaseToken: 'broken', productId: 'supporter' }), { ok: false, error: 'unavailable' });
  assertEquals(await store.lookup({ store: 'google', purchaseToken: 'x', productId: 'coins' }), { ok: false, error: 'unknown_product' });
  assertEquals(calls.length, 4);
});

Deno.test('D92 Google: confirm acknowledges a new plan (also after a plan change) and consumes gifts', async () => {
  const { store, calls } = fakeGoogle({
    'purchases/subscriptions/supporter/tokens/tok-2:acknowledge': { status: 200 },
    'purchases/products/gift_10/tokens/g-1:consume': { status: 200 },
  });
  const change = fromSubscription('tok-2', subscription({ linkedPurchaseToken: 'tok-1' }));
  assert(change.ok);
  await store.confirm(change.value);
  const gift = fromProduct('g-1', 'gift_10', { purchaseState: 0, consumptionState: 0 });
  assert(gift.ok);
  await store.confirm(gift.value);
  // Already acknowledged: nothing to do.
  const acked = fromSubscription('tok-3', subscription({ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' }));
  assert(acked.ok);
  await store.confirm(acked.value);
  assertEquals(calls, [
    'POST purchases/subscriptions/supporter/tokens/tok-2:acknowledge',
    'POST purchases/products/gift_10/tokens/g-1:consume',
  ]);
});

Deno.test('D92 Google: a refund notice is confirmed with the Voided Purchases API', async () => {
  const { store } = fakeGoogle({
    'purchases/subscriptionsv2/tokens/tok-1': { status: 200, body: subscription({ subscriptionState: 'SUBSCRIPTION_STATE_CANCELED' }) },
    'purchases/voidedpurchases': { status: 200, body: { voidedPurchases: [{ purchaseToken: 'tok-1' }] } },
  });
  const refunded = await store.lookup({ store: 'google', purchaseToken: 'tok-1', productId: 'supporter', checkVoided: true });
  assert(refunded.ok);
  assertEquals(refunded.value.status, 'refunded');
});

const encode = (o: unknown) => btoa(JSON.stringify(o));

Deno.test('D92 Google notice: each kind names what to look up again', () => {
  const at = (n: Record<string, unknown>) => hintFromNotification({ version: '1.0', packageName: PKG, eventTimeMillis: '1', ...n }, PKG);
  assertEquals(at({ subscriptionNotification: { version: '1.0', notificationType: 2, purchaseToken: 'tok-1' } }), {
    ok: true,
    value: { kind: 'lookup', proof: { store: 'google', purchaseToken: 'tok-1', productId: 'supporter' } },
  });
  assertEquals(at({ oneTimeProductNotification: { version: '1.0', notificationType: 1, purchaseToken: 'g', sku: 'gift_10' } }), {
    ok: true,
    value: { kind: 'lookup', proof: { store: 'google', purchaseToken: 'g', productId: 'gift_10' } },
  });
  assertEquals(at({ voidedPurchaseNotification: { purchaseToken: 'g', orderId: 'GPA.1', productType: 2, refundType: 1 } }), {
    ok: true,
    value: { kind: 'lookup', proof: { store: 'google', purchaseToken: 'g', productId: null, checkVoided: true } },
  });
  assertEquals(at({ testNotification: { version: '1.0' } }), { ok: true, value: { kind: 'ignore' } });
  assertEquals(hintFromNotification({ packageName: 'com.other', testNotification: {} }, PKG), { ok: false, error: 'invalid' });
});

// A Google-like signer for OIDC tokens, with its own key set.
async function signer() {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const pub = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey;
  const jwk: Jwk = { kid: 'k1', kty: 'RSA', n: pub.n!, e: pub.e! };
  const sign = async (claims: Record<string, unknown>, kid = 'k1') => {
    const h = base64UrlEncode(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
    const p = base64UrlEncode(JSON.stringify(claims));
    const s = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${h}.${p}`)));
    return `Bearer ${h}.${p}.${base64UrlEncode(s)}`;
  };
  return { sign, keys: () => Promise.resolve([jwk]) };
}

const good = (now: number) => ({
  iss: 'https://accounts.google.com',
  aud: PUSH.audience,
  email: PUSH.serviceAccount,
  email_verified: true,
  iat: Math.floor(now / 1000),
  exp: Math.floor(now / 1000) + 3600,
});

Deno.test('D92 Google notice: only Google\'s token for our push subscription is accepted', async () => {
  const now = Date.now();
  const { sign, keys } = await signer();
  const other = await signer();
  const check = (auth: string | null) => verifyPushToken(auth, PUSH, keys, now);
  assertEquals(await check(await sign(good(now))), { ok: true, value: true });
  const forged = { ok: false as const, error: 'forged' as const };
  assertEquals(await check(null), forged);
  assertEquals(await check(await other.sign(good(now))), forged);
  assertEquals(await check(await sign({ ...good(now), aud: 'https://evil.example' })), forged);
  assertEquals(await check(await sign({ ...good(now), email: 'someone@gmail.com' })), forged);
  assertEquals(await check(await sign({ ...good(now), email_verified: false })), forged);
  assertEquals(await check(await sign({ ...good(now), iss: 'https://evil.example' })), forged);
  assertEquals(await check(await sign({ ...good(now), exp: Math.floor(now / 1000) - 600 })), forged);
  assertEquals(await check(await sign(good(now), 'unknown-kid')), forged);
});

Deno.test('D92 Google notice: the reader checks the token, then the package', async () => {
  const now = Date.now();
  const { sign, keys } = await signer();
  const reader = new GoogleNoticeReader(PKG, PUSH, keys, () => now);
  const push = (auth: string | null, n: unknown) =>
    new Request('http://x', {
      method: 'POST',
      headers: auth ? { Authorization: auth } : {},
      body: JSON.stringify({ message: { data: encode(n), messageId: '1' }, subscription: 'projects/p/subscriptions/s' }),
    });
  const n = { packageName: PKG, subscriptionNotification: { notificationType: 4, purchaseToken: 'tok-1' } };
  const read = await reader.read(push(await sign(good(now)), n));
  assert(read.ok && read.value.kind === 'lookup');
  assertEquals(await reader.read(push(null, n)), { ok: false, error: 'forged' });
});

Deno.test('D108 Google: route by verified item, acknowledge Heroes only and match the refunded order', async () => {
  const item = {
    productId: 'bibleheroes', expiryTime: '2027-02-01T09:00:00Z', latestSuccessfulOrderId: 'paid',
    offerDetails: { basePlanId: 'quarterly' }, autoRenewingPlan: { autoRenewEnabled: true },
  };
  const raw = subscription({ lineItems: [item], linkedPurchaseToken: 'before', testPurchase: {} });
  const proof = { store: 'google' as const, productId: 'supporter', purchaseToken: 'now', checkVoided: true };
  const server = (orderId: string) => fakeGoogle({
    'purchases/subscriptionsv2/tokens/now': { status: 200, body: raw },
    'purchases/voidedpurchases': { status: 200, body: { voidedPurchases: [{ purchaseToken: 'now', orderId }] } },
    'purchases/subscriptions/bibleheroes/tokens/now:acknowledge': { status: 200 },
  });
  const { store, calls } = server('old');
  const found = await store.lookup(proof);
  assert(found.ok && found.value.kind === 'heroes');
  const p = found.value;
  assertEquals([p.status, p.planId, p.orderId, p.replacesStorePurchaseId, p.accountId, p.isTest],
    ['active', 'quarterly', 'paid', 'before', null, true]);
  await store.confirm(p);
  assertEquals(calls.at(-1), 'POST purchases/subscriptions/bibleheroes/tokens/now:acknowledge');
  const refund = await server('paid').store.lookup(proof);
  assert(refund.ok && refund.value.status === 'refunded' && !refund.value.needsAcknowledge);
  const pending = fromSubscription('now', { ...raw, subscriptionState: 'SUBSCRIPTION_STATE_PENDING' });
  assert(pending.ok && !pending.value.needsAcknowledge && !pending.value.paidUntil);
  const grace = fromSubscription('now', { ...raw, subscriptionState: 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' });
  assert(grace.ok && grace.value.kind === 'heroes' && !grace.value.paidUntil && grace.value.graceUntil === item.expiryTime);
  assert(!fromSubscription('now', { ...raw, lineItems: [{ ...item, offerDetails: { basePlanId: 'weekly' } }] }).ok);
  assert(!fromSubscription('before', raw).ok);
});
