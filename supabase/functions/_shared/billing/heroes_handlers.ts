import type { Authenticate } from '../auth.ts';
import type { Sql, TransactionSql } from '../deps.ts';
import { z } from '../deps.ts';
import { heroesCheckIsFresh } from '../domain/heroAccess.ts';
import { HEROES_GOOGLE_ID, HEROES_PLANS, type HeroesPurchase } from '../domain/heroesBilling.ts';
import type { SupportStore } from '../domain/supportPurchase.ts';
import { safeErrorCategory } from '../error_log.ts';
import { errorResponse, invalidRequest, json, readJsonBody } from '../http.ts';
import { readProfile } from '../store.ts';
import type { Proof, PurchaseStore } from '../support/types.ts';
import {
  accountHeads,
  claimChain,
  findRow,
  headOf,
  lockChainOf,
  predecessorPending,
  proofForRow,
  viewOf,
  type HeroesRow,
  type HeroesView,
} from './heroes_access.ts';
import { saveHeroes } from './heroes_store.ts';
import { clientIp, withinRateLimit } from './rate_limit.ts';
import { isSimulated, SIM_ACTIONS, SIM_TOKEN } from './simulated_store.ts';

/* D108, H5: POST /functions/v1/verify-heroes (after a purchase or "Restore purchases", guest or
   account), claim-heroes (an account takes an unclaimed purchase, after consent) and
   heroes-access (the current access; a store check from the last hour is enough). Proofs travel
   only in the HTTPS body and are never logged, stored or echoed. */

export const HeroesProofSchema = z.discriminatedUnion('store', [
  z.strictObject({ store: z.literal('apple'), signedTransaction: z.string().min(20).max(20_000) }),
  z.strictObject({ store: z.literal('google'), purchaseToken: z.string().min(1).max(1000) }),
  z.strictObject({
    store: z.literal('simulated'),
    platform: z.enum(['apple', 'google']),
    token: z.string().regex(SIM_TOKEN),
    plan: z.enum(HEROES_PLANS).optional(),
    action: z.enum(SIM_ACTIONS).optional(),
  }),
]);
export type HeroesProof = z.infer<typeof HeroesProofSchema>;
const WithProof = z.strictObject({ proof: HeroesProofSchema });
const MaybeProof = z.strictObject({ proof: HeroesProofSchema.optional() });
const PackRequest = z.strictObject({
  level: z.int().min(1).max(999),
  lang: z.enum(['hy', 'en', 'ru']),
  proof: HeroesProofSchema.optional(),
});

/** H6: a short-lived download of one paid pack (heroes_pack.ts). Null when there is none. */
export type PackLink = { path: string; sha256: string; version: number; lessons: number; expiresAt: string };
export type PackLinker = (level: number, lang: 'hy' | 'en' | 'ru') => Promise<PackLink | null>;

export type HeroesReply = { access: HeroesView | null };
export type HeroesMode = 'verify' | 'claim' | 'access' | 'pack';

export type HeroesDeps = {
  now: () => Date;
  authenticate: Authenticate;
  sql: Sql;
  stores: Record<SupportStore, PurchaseStore | null>;
  /** Null on production: the simulated store is refused there (D106). */
  simulated: Record<SupportStore, PurchaseStore | null> | null;
  /** Null when HEROES_RATE_LIMIT_SALT is missing on a cloud project. */
  salt: string | null;
  /** heroes-pack only. */
  packLink?: PackLinker;
};

type Failure = { status: number; code: string; message: string };
const fail = (status: number, code: string, message: string): Failure => ({ status, code, message });
const CLAIMED = fail(409, 'purchase_claimed', 'Sign in to the account that uses this subscription.');
const OTHER = fail(409, 'purchase_other_account', 'This subscription is used by another account.');
const PENDING = fail(409, 'verification_pending', 'The store is still confirming a plan change. Try again later.');

function toProof(p: HeroesProof, mode: HeroesMode): Proof {
  switch (p.store) {
    case 'apple':
      return { store: 'apple', signedTransaction: p.signedTransaction };
    case 'google':
      return { store: 'google', productId: HEROES_GOOGLE_ID, purchaseToken: p.purchaseToken };
    case 'simulated':
      // Only a purchase or a simulated store event may change the simulated store's state.
      return mode === 'verify' ? { ...p } : { store: 'simulated', platform: p.platform, token: p.token };
  }
}

function storeFor(deps: HeroesDeps, proof: Proof | { store: 'simulated'; platform: SupportStore }) {
  if (proof.store === 'simulated') return deps.simulated?.[proof.platform] ?? null;
  return deps.stores[proof.store];
}

function storeForRow(deps: HeroesDeps, row: HeroesRow): PurchaseStore | null {
  return isSimulated(row.purchase_id) ? (deps.simulated?.[row.store] ?? null) : deps.stores[row.store];
}

const proofKey = (p: HeroesProof) =>
  p.store === 'apple' ? p.signedTransaction : p.store === 'google' ? p.purchaseToken : p.token;

/** Decide for one chain: guests only while nobody owns it; accounts claim in verify and claim. */
async function decide(
  tx: TransactionSql,
  row: HeroesRow,
  caller: string | null,
  mode: HeroesMode,
  now: string,
): Promise<{ ok: true; view: HeroesView | null } | { ok: false; failure: Failure }> {
  // A signed-in person who hasn't accepted the terms yet is answered as a guest (verify), or
  // refused (claim). Consent comes before any purchase is linked to an account (R27, D108).
  let who = caller;
  if (caller && mode !== 'access' && !(await readProfile(tx, caller))?.consented) {
    if (mode === 'claim')
      return { ok: false, failure: fail(403, 'consent_required', 'Accept the terms first.') };
    who = null;
  }
  const chain = await lockChainOf(tx, row.id);
  const head = headOf(chain) ?? row;
  const owner = chain.find((r) => r.user_id !== null)?.user_id ?? null;
  if (owner !== null && owner === who) return { ok: true, view: viewOf(head, who, now) };
  if (predecessorPending(chain)) return { ok: false, failure: PENDING };
  if (owner !== null) return { ok: false, failure: who ? OTHER : CLAIMED };
  if (who && mode !== 'access' && (await claimChain(tx, chain, who)) === 'other_account')
    return { ok: false, failure: OTHER };
  return { ok: true, view: viewOf(head, who, now) };
}

/** Ask the store, save what it says, then decide. */
async function checkWithStore(
  deps: HeroesDeps,
  store: PurchaseStore,
  proof: Proof,
  caller: string | null,
  mode: HeroesMode,
): Promise<{ ok: true; view: HeroesView | null } | { ok: false; failure: Failure }> {
  const found = await store.lookup(proof);
  if (!found.ok) {
    switch (found.error) {
      case 'not_found':
        return { ok: false, failure: fail(404, 'purchase_not_found', 'The store does not know this purchase.') };
      case 'unknown_product':
        return { ok: false, failure: fail(400, 'unknown_product', 'This is not a Bible Heroes subscription.') };
      case 'unavailable':
        return { ok: false, failure: fail(503, 'store_unreachable', 'The store did not answer. Try again later.') };
    }
  }
  if (found.value.kind !== 'heroes')
    return { ok: false, failure: fail(400, 'unknown_product', 'This is not a Bible Heroes subscription.') };
  const purchase: HeroesPurchase = found.value;
  const now = deps.now().toISOString();
  const { confirm, outcome } = await deps.sql.begin(async (tx) => {
    const confirm = await saveHeroes(tx, purchase, now);
    const row = await findRow(tx, purchase.store, purchase.storePurchaseId, purchase.isTest);
    if (!row) throw new Error('heroes_row_missing');
    return { confirm, outcome: await decide(tx, row, caller, mode, now) };
  });
  // Only after it is saved: Google acknowledges. If that fails, reconcile retries within the hour.
  if (confirm) {
    try {
      await store.confirm(purchase);
    } catch {
      return { ok: false, failure: fail(503, 'store_unreachable', 'The store did not answer. Try again later.') };
    }
  }
  return outcome;
}

/** An account's access: saved checks from the last hour are used as they are (D108). */
async function accountAccess(deps: HeroesDeps, caller: string): Promise<HeroesView | null> {
  const stale = await deps.sql.begin((tx) => accountHeads(tx, caller));
  for (const row of stale) {
    if (heroesCheckIsFresh(row.checked_at.toISOString(), deps.now().toISOString())) continue;
    const store = storeForRow(deps, row);
    const found = store ? await store.lookup(proofForRow(row)) : null;
    // A slow or unreachable store keeps the saved state, which still ends on its paid date.
    if (!found?.ok || found.value.kind !== 'heroes') continue;
    const purchase = found.value;
    const checked = deps.now().toISOString();
    const confirm = await deps.sql.begin((tx) => saveHeroes(tx, purchase, checked));
    if (confirm && store) await store.confirm(purchase).catch(() => undefined);
  }
  const now = deps.now().toISOString();
  const heads = await deps.sql.begin((tx) => accountHeads(tx, caller));
  const views = heads.flatMap((r) => viewOf(r, caller, now) ?? []);
  return views.find((v) => v.accessUntil !== null) ?? views[0] ?? null;
}

/** A proof's saved chain, when its last store check is fresh enough to answer without the store. */
async function freshAnswer(
  deps: HeroesDeps,
  store: PurchaseStore,
  proof: Proof,
  caller: string | null,
) {
  const id =
    proof.store === 'google' ? proof.purchaseToken
    : proof.store === 'simulated' ? proof.token
    : ((await store.identify?.(proof)) ?? null);
  // A simulated purchase is answered only for a simulated proof.
  if (!id || isSimulated(id) !== (proof.store === 'simulated')) return null;
  const now = deps.now().toISOString();
  return await deps.sql.begin(async (tx) => {
    const row = await findRow(tx, store.store, id);
    if (!row) return null;
    const chain = await lockChainOf(tx, row.id);
    const head = headOf(chain);
    if (!head || !heroesCheckIsFresh(head.checked_at.toISOString(), now)) return null;
    return await decide(tx, row, caller, 'access', now);
  });
}

export async function handleHeroes(req: Request, deps: HeroesDeps, mode: HeroesMode): Promise<Response> {
  if (req.method !== 'POST') return errorResponse(405, 'method_not_allowed', 'Use POST.');
  const caller = await deps.authenticate(req);
  if (mode === 'claim' && caller === null) return errorResponse(401, 'unauthorized', 'Sign in again.');
  const body = await readJsonBody(req);
  if (!body.ok) return body.response;
  // Access and downloads need an account or a store proof, before anything else is read.
  const hasProof = typeof body.value === 'object' && body.value !== null && 'proof' in body.value;
  if (mode !== 'verify' && caller === null && !hasProof)
    return errorResponse(401, 'unauthorized', 'Sign in again.');
  const parsed = (mode === 'pack' ? PackRequest : mode === 'access' ? MaybeProof : WithProof).safeParse(body.value);
  if (!parsed.success) return invalidRequest(parsed.error);
  const input = parsed.data.proof;
  const pack = mode === 'pack' ? (parsed.data as z.infer<typeof PackRequest>) : null;
  // Downloads check access exactly like heroes-access: never claim, a fresh hour is enough.
  const check: HeroesMode = mode === 'pack' ? 'access' : mode;
  if (!deps.salt) return errorResponse(503, 'not_configured', 'Try again later.');
  const proof = input ? toProof(input, check) : null;
  const store = proof ? storeFor(deps, proof) : null;
  if (proof && !store)
    return errorResponse(503, 'store_not_available', 'Bible Heroes through this store is not available.');

  try {
    const salt = deps.salt;
    const allowed = await deps.sql.begin((tx) =>
      withinRateLimit(tx, salt, { ip: clientIp(req), proof: input ? proofKey(input) : null }, deps.now().toISOString()),
    );
    if (!allowed) return errorResponse(429, 'rate_limited', 'Too many checks. Try again later.');
    let view: HeroesView | null;
    if (!proof || !store) view = await accountAccess(deps, caller ?? '');
    else {
      const fresh = check === 'access' ? await freshAnswer(deps, store, proof, caller) : null;
      const result = fresh ?? (await checkWithStore(deps, store, proof, caller, check));
      if (!result.ok) return errorResponse(result.failure.status, result.failure.code, result.failure.message);
      view = result.view;
    }
    if (!pack) return json(200, { access: view } satisfies HeroesReply);
    // D108: paid packs only with access now; the link works for minutes and one file only.
    if (!view?.accessUntil) return errorResponse(403, 'no_access', 'Bible Heroes is not active.');
    const link = deps.packLink ? await deps.packLink(pack.level, pack.lang) : null;
    return link ? json(200, link) : errorResponse(404, 'pack_not_found', 'No such story here.');
  } catch (e) {
    console.error('heroes failed', mode, safeErrorCategory(e));
    return errorResponse(500, 'internal', 'Something went wrong. Try again later.');
  }
}
