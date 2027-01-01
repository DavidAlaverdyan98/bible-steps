import type { HeroesAccessInfo, HeroesApi, HeroesError, HeroesProof, SimAction } from '@/api/heroesApi';
import type { HeroesPlan } from '@/domain/heroesBilling.ts';
import { storeErrorOutcome, type VerifyOutcome } from '@/domain/supportPayments.ts';
import type { HeroesData } from '@/state/heroes';

import type { HeroesOffer, HeroesSource } from './heroesSource';

/* D108, H5: the phone's Bible Heroes flow. The server decides; the phone keeps only the last
   answer (state/heroes.ts). A guest presents the store's proof each time; a signed-in account with
   consent claims its store purchase, after which the account works on every phone. */

export type HeroesFlowDeps = {
  api: HeroesApi | null;
  source: () => HeroesSource | null;
  /** The signed-in account that has accepted the terms, or null (guest). */
  account: () => string | null;
  state: { get: () => HeroesData; set: (a: HeroesAccessInfo | null, owner: string | null) => void };
  /** After access changed: download or delete paid packs (H6). */
  changed?: (access: HeroesAccessInfo | null) => Promise<void>;
};

export type BuyOutcome =
  | 'active'
  | 'pending'
  | 'cancelled'
  | 'offline'
  | 'other_account'
  | 'claimed'
  | 'unavailable'
  | 'manage_other_store'
  | 'resolve_billing'
  | 'restore'
  | 'failed';

export type RestoreOutcome = 'restored' | 'nothing' | 'offline' | 'claimed' | 'other_account' | 'failed';
export type RefreshOutcome = 'ok' | 'offline' | 'claimed' | 'other_account' | 'failed';

const BUY_WAIT_MS = 10 * 60_000;

function outcomeOf(r: { ok: true; value: HeroesAccessInfo | null } | { ok: false; error: HeroesError }): VerifyOutcome {
  if (!r.ok) {
    switch (r.error) {
      case 'offline':
        return 'offline';
      case 'claimed':
      case 'other_account':
        return 'other_account';
      case 'not_found':
        return 'not_ours';
      case 'unavailable':
        return 'not_available';
      case 'pending':
        return 'pending';
      default:
        return 'failed';
    }
  }
  if (r.value?.status === 'pending') return 'pending';
  return r.value?.accessUntil ? 'saved' : 'ended';
}

export function createHeroesFlow(deps: HeroesFlowDeps) {
  let waiting: ((o: BuyOutcome) => void) | null = null;
  let lastError: HeroesError | null = null;

  async function apply(access: HeroesAccessInfo | null, owner: string | null) {
    deps.state.set(access, owner);
    await deps.changed?.(access);
  }

  /** A purchase, restore or simulated event: verify-heroes asks the store, and claims it for a
      signed-in account that accepted the terms (D108). */
  async function send(proof: HeroesProof) {
    const api = deps.api;
    if (!api) return { ok: false as const, error: 'unavailable' as const };
    const owner = deps.account();
    const r = await api.verify(proof);
    if (r.ok) await apply(r.value, owner);
    else lastError = r.error;
    return r;
  }

  async function handleProof(proof: HeroesProof): Promise<VerifyOutcome> {
    const r = await send(proof);
    const outcome = outcomeOf(r);
    if (waiting) {
      const done = waiting;
      waiting = null;
      if (!r.ok) done(r.error === 'claimed' ? 'claimed' : r.error === 'other_account' ? 'other_account' : r.error === 'offline' ? 'offline' : 'failed');
      else done(outcome === 'pending' ? 'pending' : outcome === 'saved' ? 'active' : 'failed');
    }
    return outcome;
  }

  function handleStoreError(code: string) {
    if (!waiting) return;
    const kind = storeErrorOutcome(code);
    if (kind === 'ignore') return;
    const done = waiting;
    waiting = null;
    done(kind === 'cancelled' ? 'cancelled' : kind === 'pending' ? 'pending' : kind === 'offline' ? 'offline' : kind === 'owned' ? 'restore' : 'failed');
  }

  /** The account's or the store's current access, checked with the server. */
  async function refresh(): Promise<RefreshOutcome> {
    const api = deps.api;
    if (!api) return 'failed';
    const owner = deps.account();
    const saved = deps.state.get();
    // Another account (or a guest after sign-out) never keeps someone else's access.
    if (saved.owner !== owner && saved.access) await apply(null, owner);
    if (owner) {
      const mine = await api.access();
      if (!mine.ok) return mine.error === 'offline' ? 'offline' : 'failed';
      if (mine.value?.accessUntil) {
        await apply(mine.value, owner);
        return 'ok';
      }
      // D108: at sign-in with consent, the store purchase on this phone is claimed.
      const proofs = (await deps.source()?.proofs(false).catch(() => [])) ?? [];
      for (const proof of proofs) {
        const r = await api.claim(proof);
        if (r.ok && r.value?.accessUntil) {
          await apply(r.value, owner);
          return 'ok';
        }
        if (!r.ok && r.error === 'other_account') return 'other_account';
      }
      await apply(mine.value, owner);
      return 'ok';
    }
    let proofs: HeroesProof[];
    try {
      proofs = (await deps.source()?.proofs(false)) ?? [];
    } catch {
      // The store isn't ready or reachable: keep what was saved (it ends on its own, D108).
      return 'offline';
    }
    let answered = proofs.length === 0;
    let outcome: RefreshOutcome = 'ok';
    let best: HeroesAccessInfo | null = null;
    for (const proof of proofs) {
      const r = await api.access(proof);
      if (r.ok) {
        answered = true;
        if (r.value?.accessUntil) {
          best = r.value;
          break;
        }
        best ??= r.value;
      } else if (r.error === 'claimed') {
        // A real answer: this purchase belongs to an account now.
        answered = true;
        outcome = 'claimed';
      } else if (r.error !== 'not_found') {
        outcome = r.error === 'offline' ? 'offline' : 'failed';
      } else answered = true;
    }
    // Only a real answer replaces saved access; a slow server or store changes nothing.
    if (answered) await apply(best, null);
    return best?.accessUntil ? 'ok' : outcome;
  }

  return {
    handleProof,
    handleStoreError,
    refresh,

    async buy(offer: HeroesOffer): Promise<BuyOutcome> {
      const source = deps.source();
      if (!source || !deps.api) return 'unavailable';
      const access = deps.state.get().access;
      const plans = access ? [access] : [];
      let timer: ReturnType<typeof setTimeout> | undefined;
      const result = new Promise<BuyOutcome>((resolve) => {
        const done = (o: BuyOutcome) => {
          clearTimeout(timer);
          resolve(o);
        };
        waiting = done;
        // The store never answered: the purchase is checked again at the next start.
        timer = setTimeout(() => {
          if (waiting === done) {
            waiting = null;
            resolve('pending');
          }
        }, BUY_WAIT_MS);
      });
      lastError = null;
      const started = await source.buy(offer, { plans, now: new Date().toISOString() }).catch(() => 'failed' as const);
      if (started !== 'requested') {
        waiting = null;
        clearTimeout(timer);
        return started;
      }
      return result;
    },

    async restore(): Promise<RestoreOutcome> {
      const source = deps.source();
      if (!source || !deps.api) return 'failed';
      let proofs: HeroesProof[];
      try {
        proofs = await source.proofs(true);
      } catch {
        return 'offline';
      }
      if (proofs.length === 0) {
        // Nothing in this store: an account may still have access bought elsewhere.
        const r = await refresh();
        return r === 'ok' && deps.state.get().access?.accessUntil ? 'restored' : r === 'offline' ? 'offline' : 'nothing';
      }
      let outcome: RestoreOutcome = 'nothing';
      for (const proof of proofs) {
        const r = await send(proof);
        if (r.ok && r.value?.accessUntil) return 'restored';
        if (!r.ok) {
          if (r.error === 'offline') outcome = 'offline';
          else if (r.error === 'claimed') outcome = 'claimed';
          else if (r.error === 'other_account') outcome = 'other_account';
          else if (outcome === 'nothing') outcome = 'failed';
        }
      }
      return outcome;
    },

    /** D106, H9: a simulated store event (development and preview only). */
    async simulate(action: SimAction, plan?: HeroesPlan): Promise<VerifyOutcome> {
      const source = deps.source();
      if (source?.kind !== 'simulated') return 'not_available';
      const [proof] = await source.proofs(false);
      if (!proof || proof.store !== 'simulated') return 'not_ours';
      const r = await send({ ...proof, action, ...(plan && { plan }) });
      return outcomeOf(r);
    },

    /** Sign-out or account deletion: forget access and paid downloads on this phone. */
    async forget() {
      await apply(null, null);
    },

    lastError: () => lastError,
  };
}

export type HeroesFlow = ReturnType<typeof createHeroesFlow>;
