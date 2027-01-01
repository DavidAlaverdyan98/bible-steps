import type { Authenticate } from '../auth.ts';
import { saveHeroes } from '../billing/heroes_store.ts';
import type { Sql } from '../deps.ts';
import { z } from '../deps.ts';
import type { StorePurchase, SupportStore } from '../domain/supportPurchase.ts';
import { safeErrorCategory } from '../error_log.ts';
import { errorResponse, invalidRequest, json, readJsonBody } from '../http.ts';
import { applyPurchase, otherStoresSupporting } from './process.ts';
import { findPurchase, supportSummary, type SupportSummary } from './support_store.ts';
import type { NoticeReader, Proof, PurchaseStore } from './types.ts';

/* D92: POST /functions/v1/verify-support (the app, after a purchase or "Restore purchases") and the
   store notice endpoints. The store is always asked; the phone's word and a notice's content are
   never trusted. Purchase IDs, order IDs and user IDs are never logged. */

export const VerifySupportSchema = z.discriminatedUnion('store', [
  z.strictObject({
    store: z.literal('google'),
    purchaseToken: z.string().min(1).max(1000),
    productId: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,99}$/),
  }),
  z.strictObject({ store: z.literal('apple'), transactionId: z.string().regex(/^[0-9]{1,30}$/) }),
]);

export type VerifySupportResponse = {
  support: SupportSummary;
  /** Stores other than this one through which the person already supports (don't pay twice). */
  otherStores: SupportStore[];
  purchase: { kind: StorePurchase['kind']; status: StorePurchase['status'] };
};

export type VerifyDeps = {
  now: () => Date;
  authenticate: Authenticate;
  sql: Sql;
  stores: Record<SupportStore, PurchaseStore | null>;
};

const unavailable = () =>
  errorResponse(503, 'store_not_available', 'Support through this store is not available.');

export async function handleVerifySupport(req: Request, deps: VerifyDeps): Promise<Response> {
  if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');
  const userId = await deps.authenticate(req);
  if (userId === null) return errorResponse(401, 'unauthorized', 'Sign in again.');
  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  const parsed = VerifySupportSchema.safeParse(body.value);
  if (!parsed.success) return invalidRequest(parsed.error);
  const input = parsed.data;
  const store = deps.stores[input.store];
  if (!store) return unavailable();

  const proof: Proof =
    input.store === 'google'
      ? { store: 'google', purchaseToken: input.purchaseToken, productId: input.productId }
      : { store: 'apple', transactionId: input.transactionId };
  const found = await store.lookup(proof);
  if (!found.ok) {
    switch (found.error) {
      case 'not_found':
        return errorResponse(404, 'purchase_not_found', 'The store does not know this purchase.');
      case 'unknown_product':
        return errorResponse(400, 'unknown_product', 'This is not a Bible Steps support product.');
      case 'unavailable':
        return errorResponse(503, 'store_unreachable', 'The store did not answer. Try again later.');
    }
  }
  const purchase = found.value;
  if (purchase.kind === 'heroes') {
    return errorResponse(400, 'unknown_product', 'This is not a Bible Steps support product.');
  }
  const now = deps.now().toISOString();

  let outcome: { ok: false } | { ok: true; body: VerifySupportResponse };
  try {
    outcome = await deps.sql.begin(async (tx) => {
      const applied = await applyPurchase(tx, purchase, userId, now);
      if (!applied.ok) return { ok: false as const };
      return {
        ok: true as const,
        body: {
          support: await supportSummary(tx, userId),
          otherStores: await otherStoresSupporting(tx, userId, purchase.store, now),
          purchase: { kind: purchase.kind, status: applied.value.status },
        },
      };
    });
  } catch (e) {
    console.error('verify-support failed', safeErrorCategory(e));
    return errorResponse(500, 'internal', 'Something went wrong. Try again later.');
  }
  if (!outcome.ok) {
    return errorResponse(409, 'purchase_other_account', 'This purchase belongs to another account.');
  }
  // Only after it is saved: Google acknowledges (or consumes a gift). If that fails the app tries
  // again; the saved row stays and the store still says it needs confirming.
  try {
    await store.confirm(purchase);
  } catch {
    console.error('verify-support confirm failed', purchase.store);
    return errorResponse(503, 'store_unreachable', 'The store did not answer. Try again later.');
  }
  return json(200, outcome.body);
}

export type NoticeDeps = {
  now: () => Date;
  sql: Sql;
  side: { store: PurchaseStore; notices: NoticeReader } | null;
};

/** A store notice: prove it is real, ask the store for the current state, save it. A 2xx tells
    the store we have it; anything else makes it send the notice again. */
export async function handleNotice(req: Request, deps: NoticeDeps): Promise<Response> {
  if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');
  if (!deps.side) return unavailable();
  const { store, notices } = deps.side;
  const hint = await notices.read(req);
  if (!hint.ok) {
    return hint.error === 'forged'
      ? errorResponse(401, 'unauthorized', 'Not from the store.')
      : errorResponse(400, 'invalid_notice', 'Not a notice.');
  }
  if (hint.value.kind === 'ignore') return json(200, { ok: true });

  let proof = hint.value.proof;
  try {
    // A voided Google gift names no product: it is the product of the saved purchase, if any.
    if (proof.store === 'google' && proof.productId === null) {
      const token = proof.purchaseToken;
      const saved = await deps.sql.begin((tx) => findPurchase(tx, 'google', token));
      if (!saved) return json(200, { ok: true });
      proof = { ...proof, productId: saved.productId };
    }
  } catch (e) {
    console.error('notice failed', store.store, safeErrorCategory(e));
    return errorResponse(500, 'internal', 'Try again.');
  }

  const checked = deps.now().toISOString();
  const eventId = hint.value.eventId;
  const found = await store.lookup(proof);
  if (!found.ok) {
    // Not ours or unknown to the store: nothing to save. The store unreachable: send it again.
    return found.error === 'unavailable'
      ? errorResponse(503, 'store_unreachable', 'Try again.')
      : json(200, { ok: true });
  }
  const purchase = found.value;
  let applied = false;
  try {
    applied = await deps.sql.begin(async (tx) => {
      if (purchase.kind === 'heroes') return saveHeroes(tx, purchase, checked, eventId);
      // A deleted account, or no account at all: save nothing (D92, R28).
      const result = await applyPurchase(tx, purchase, null, deps.now().toISOString());
      return result.ok;
    });
  } catch (e) {
    console.error('notice failed', store.store, safeErrorCategory(e));
    return errorResponse(500, 'internal', 'Try again.');
  }
  if (applied) {
    try {
      await store.confirm(purchase);
    } catch {
      console.error('notice confirm failed', store.store);
      return errorResponse(503, 'store_unreachable', 'Try again.');
    }
  }
  return json(200, { ok: true });
}
