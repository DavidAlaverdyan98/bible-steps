import { createStore } from 'zustand/vanilla';

import type { ApiError } from '@/api/backend';
import type { SupportApi } from '@/api/supportApi';
import { offerRef } from '@/domain/supportOffers.ts';
import {
  GOOGLE_PLAN_CHANGE_MODE,
  newLamp,
  savedOutcome,
  shouldFinish,
  shouldVerify,
  storeErrorOutcome,
  type SupportSummary,
  type VerifyOutcome,
} from '@/domain/supportPayments.ts';
import { GOOGLE_SUBSCRIPTION_ID } from '@/domain/supportPurchase.ts';
import { log } from '@/lib/log';
import { LAMP_STYLES, type LampStyleId } from '@/ui/hero/lampStyles';

import { StoreError, type StorePort, type StorePurchase } from './storePort';
import type {
  PurchaseError,
  PurchaseResult,
  RestoreResult,
  SupportOffer,
  SupportOffers,
} from './supportSource';

/*
 * D92: real payments. The store takes the money; verify-support checks it with the store and saves
 * it; only then is the purchase finished in the store (iOS finish, Google acknowledge or consume).
 * If the app closes or goes offline in between, the store keeps the purchase open and `resume`
 * checks it again the next time the app opens: nobody pays and gets nothing.
 */

export type PaymentsState = {
  summary: SupportSummary | null;
  offers: SupportOffers;
};

export type PaymentsDeps = {
  /** Null where this phone has no store (web) or the store switch is off. */
  port: StorePort | null;
  /** Null when this build has no accounts. */
  api: SupportApi | null;
  /** The signed-in user's random account ID (never an email); the store ties purchases to it. */
  userId: () => string | null;
};

const verifyOutcome = (e: ApiError): VerifyOutcome => {
  if (e.kind === 'offline') return 'offline';
  if (e.kind !== 'server') return 'failed';
  switch (e.code) {
    case 'purchase_other_account':
      return 'other_account';
    case 'unknown_product':
    case 'purchase_not_found':
      return 'not_ours';
    case 'store_not_available':
      return 'not_available';
    // The store didn't answer the server: like offline, try again later.
    case 'store_unreachable':
      return 'offline';
    default:
      return 'failed';
  }
};

export function createPayments(deps: PaymentsDeps) {
  const state = createStore<PaymentsState>()(() => ({
    summary: null,
    offers: { state: 'loading' },
  }));
  /** The purchase the open payment sheet is for, waiting for the store's answer. */
  let waiting: {
    productId: string;
    resolve: (answer: StorePurchase | StoreError) => void;
  } | null = null;

  async function refresh(): Promise<void> {
    if (!deps.api || deps.userId() === null) return;
    const status = await deps.api.status();
    if (status.ok) state.setState({ summary: status.value });
  }

  /** Sends one paid purchase to the server, and finishes it in the store only if it was saved. */
  async function check(purchase: StorePurchase): Promise<VerifyOutcome> {
    if (!shouldVerify(purchase.state)) return 'pending';
    if (!deps.api || !purchase.proof) return 'failed';
    const reply = await deps.api.verify(purchase.proof);
    const outcome: VerifyOutcome = reply.ok
      ? savedOutcome(reply.value.purchase.status)
      : verifyOutcome(reply.error);
    if (reply.ok) state.setState({ summary: reply.value.support });
    if (shouldFinish(outcome) && deps.port) {
      try {
        await deps.port.finish(purchase);
      } catch {
        // Saved on the server (which also acknowledges on Google); finishing again later is fine.
        log.warn('A support purchase could not be finished in the store yet');
      }
    }
    return outcome;
  }

  function onPurchase(purchase: StorePurchase) {
    if (waiting && waiting.productId === purchase.productId) {
      waiting.resolve(purchase);
      waiting = null;
      return;
    }
    // A purchase finishing on its own: a pending payment now paid, a renewal, Ask to Buy.
    void check(purchase);
  }

  function onError(error: StoreError) {
    if (!waiting || storeErrorOutcome(error.code) === 'ignore') return;
    waiting.resolve(error);
    waiting = null;
  }

  /** Every purchase the store says this person owns, checked with the server. */
  async function checkOwned(): Promise<{ saved: number; offline: boolean }> {
    if (!deps.port) return { saved: 0, offline: false };
    let owned: StorePurchase[];
    try {
      owned = await deps.port.owned();
    } catch (e) {
      return { saved: 0, offline: storeErrorOutcome(codeOf(e)) === 'offline' };
    }
    let saved = 0;
    let offline = false;
    for (const p of owned) {
      const outcome = await check(p);
      if (outcome === 'saved') saved += 1;
      if (outcome === 'offline') offline = true;
    }
    return { saved, offline };
  }

  async function runningGoogleToken(): Promise<string | null> {
    if (!deps.port || deps.port.store !== 'google') return null;
    const s = state.getState().summary;
    if (!s?.isSupporter || s.store !== 'google') return null;
    try {
      const owned = await deps.port.owned();
      const running = owned.find(
        (p) =>
          p.kind === 'monthly' && p.productId === GOOGLE_SUBSCRIPTION_ID && p.state === 'purchased',
      );
      return running?.proof?.store === 'google' ? running.proof.purchaseToken : null;
    } catch {
      return null;
    }
  }

  async function buy(offer: SupportOffer): Promise<PurchaseResult> {
    const fail = (error: PurchaseError): PurchaseResult => ({ ok: false, error });
    const port = deps.port;
    const accountId = deps.userId();
    if (!port || !deps.api || accountId === null) return fail('failed');
    const ref = offerRef(port.store, offer.kind, offer.amount);
    if (!ref) return fail('failed');
    const before = state.getState().summary?.lamps ?? [];
    const running = offer.kind === 'monthly' ? await runningGoogleToken() : null;
    const replaces = running ? { token: running, mode: GOOGLE_PLAN_CHANGE_MODE } : null;

    const answer = new Promise<StorePurchase | StoreError>((resolve) => {
      waiting = { productId: ref.productId, resolve };
    });
    try {
      await port.buy({ ref, accountId, replaces });
    } catch (e) {
      const error = e instanceof StoreError ? e : new StoreError(codeOf(e));
      if (storeErrorOutcome(error.code) !== 'ignore') {
        waiting?.resolve(error);
        waiting = null;
      }
    }
    const result = await answer;

    if (result instanceof StoreError) {
      switch (storeErrorOutcome(result.code)) {
        case 'cancelled':
          return fail('cancelled');
        case 'pending':
          return fail('pending');
        case 'offline':
          return fail('offline');
        case 'owned': {
          // Bought before (maybe on another phone): check it with the server like a restore.
          const { saved } = await checkOwned();
          return saved > 0 ? { ok: true, value: { kind: offer.kind, lamp: null } } : fail('failed');
        }
        default:
          return fail('failed');
      }
    }
    const outcome = await check(result);
    switch (outcome) {
      case 'saved': {
        const after = state.getState().summary?.lamps ?? [];
        return { ok: true, value: { kind: offer.kind, lamp: asLamp(newLamp(before, after)) } };
      }
      case 'pending':
        return fail('pending');
      case 'other_account':
        return fail('other_account');
      case 'ended':
        return fail('failed');
      // Paid, but not saved yet: the purchase stays open and is checked again at the next start.
      default:
        return fail('unconfirmed');
    }
  }

  async function restore(): Promise<RestoreResult> {
    if (!deps.port || deps.userId() === null) return 'failed';
    try {
      await deps.port.restore();
    } catch (e) {
      const outcome = storeErrorOutcome(codeOf(e));
      if (outcome === 'offline') return 'offline';
      if (outcome === 'cancelled') return 'nothing';
      return 'failed';
    }
    const { saved, offline } = await checkOwned();
    await refresh();
    if (saved > 0) return 'restored';
    return offline ? 'offline' : 'nothing';
  }

  async function loadOffers(): Promise<void> {
    if (!deps.port) {
      state.setState({ offers: { state: 'unavailable' } });
      return;
    }
    state.setState({ offers: { state: 'loading' } });
    let got: Awaited<ReturnType<StorePort['offers']>>;
    try {
      got = await deps.port.offers();
    } catch {
      got = { ok: false, error: 'unavailable' };
    }
    if (!got.ok) {
      state.setState({ offers: { state: got.error } });
      return;
    }
    // D92: never an empty price. No product with a price: support isn't available here.
    const offers = usableOffers(got.offers);
    state.setState({
      offers:
        offers.length === 0
          ? { state: 'unavailable' }
          : {
              state: 'ready',
              monthly: offers.filter((o) => o.kind === 'monthly'),
              once: offers.filter((o) => o.kind === 'once'),
            },
    });
  }

  /** At start and after signing in (also on a new phone): the server's answer, then open purchases. */
  async function resume(): Promise<void> {
    if (deps.userId() === null) return;
    await refresh();
    await checkOwned();
  }

  /** Listens to the store for as long as the app runs. Returns the way to stop. */
  function start(): () => void {
    return deps.port ? deps.port.listen(onPurchase, onError) : () => undefined;
  }

  function forget(): void {
    state.setState({ summary: null });
  }

  function setBadgeVisible(visible: boolean): void {
    const s = state.getState().summary;
    if (s) state.setState({ summary: { ...s, badgeVisible: visible } });
  }

  return { state, refresh, resume, buy, restore, loadOffers, start, forget, setBadgeVisible };
}

export type Payments = ReturnType<typeof createPayments>;

/**
 * D92: the offers the screens may show: each with the store's price text (a blank one is dropped)
 * and each amount once, in the store's order.
 */
export function usableOffers(offers: readonly SupportOffer[]): SupportOffer[] {
  const seen = new Set<string>();
  return offers.filter((o) => {
    const key = `${o.kind}:${String(o.amount)}`;
    if (o.price.trim() === '' || o.label.trim() === '' || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** A lamp ID from the server, if this app knows the style. */
export function asLamp(id: string | null): LampStyleId | null {
  return LAMP_STYLES.find((style) => style.id === id)?.id ?? null;
}

function codeOf(e: unknown): string {
  if (e instanceof StoreError) return e.code;
  return typeof e === 'object' && e !== null && 'code' in e && typeof e.code === 'string'
    ? e.code
    : 'unknown';
}
