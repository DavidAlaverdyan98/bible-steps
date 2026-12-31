import { Platform } from 'react-native';
import { create } from 'zustand';

import { amountsFor, shortPrice, storeForPlatform } from '@/domain/supportOffers.ts';
import { nextLamp, type PurchaseKind, type SupportStore } from '@/domain/supportPurchase.ts';
import { addDays, type LocalDate } from '@/domain/time.ts';
import { today } from '@/lib/clock';
import type { LampStyleId } from '@/ui/hero/lampStyles';

import {
  NO_SUPPORT,
  type PurchaseError,
  type RestoreResult,
  type SupportInfo,
  type SupportOffer,
  type SupportOffers,
  type SupportSource,
} from './supportSource';

/**
 * D92: the test payment source, for development builds only (imported by `devSupport.ts` and the
 * dev gallery's panel; Metro leaves both out of preview and production bundles). Chosen in the
 * dev gallery; "not a supporter" by default. The marker lets check:release-bundle find it.
 */
export const TEST_SOURCE_MARKER = 'dev-test-payment-source';
export const FAKE_SUPPORT_STATES = ['none', 'active', 'cancelled', 'ended'] as const;
export type FakeSupportState = (typeof FAKE_SUPPORT_STATES)[number];
/** What the fake store answers: prices, the next payment, "Restore purchases". */
export const FAKE_OFFER_STATES = ['ready', 'loading', 'offline', 'unavailable'] as const;
export type FakeOfferState = (typeof FAKE_OFFER_STATES)[number];
export const FAKE_OUTCOMES = [
  'success',
  'cancelled',
  'pending',
  'failed',
  'offline',
  'other_account',
] as const;
export type FakeOutcome = (typeof FAKE_OUTCOMES)[number];
export const FAKE_RESTORE = ['restored', 'nothing', 'offline', 'failed'] as const;
/** `this`: the plan runs in this phone's store; `other`: in the other one. */
export type FakePlanStore = 'this' | 'other';
export type FakePrices = 'usd' | 'long';

const COLLECTED: readonly LampStyleId[] = ['pomegranate', 'apricot', 'sevan'];
/** The next lamp, or the end of the paid period, is this many days away. */
const DAYS_LEFT = 12;

export type FakeInfoOptions = {
  store?: SupportStore;
  amount?: number;
  collected?: readonly LampStyleId[];
};

/** The fake support info for one state, as of `day`. */
export function fakeSupportInfo(
  state: FakeSupportState,
  day: LocalDate,
  badgeVisible: boolean,
  { store = 'google', amount = 3, collected = COLLECTED }: FakeInfoOptions = {},
): SupportInfo {
  const plan = { amount, currency: 'USD', store };
  switch (state) {
    case 'none':
      return NO_SUPPORT;
    case 'active':
      return {
        status: 'active',
        plan,
        collected,
        nextLampOn: addDays(day, DAYS_LEFT),
        endsOn: null,
        badgeVisible,
      };
    case 'cancelled':
      return {
        status: 'cancelled',
        plan,
        collected,
        nextLampOn: null,
        endsOn: addDays(day, DAYS_LEFT),
        badgeVisible,
      };
    case 'ended':
      return { ...NO_SUPPORT, status: 'ended', collected };
  }
}

/** The fake store's offers: US dollars, or very long prices to check the layout. */
export function fakeOffers(prices: FakePrices): { monthly: SupportOffer[]; once: SupportOffer[] } {
  const offer = (kind: PurchaseKind, amount: number): SupportOffer => {
    const price =
      prices === 'usd'
        ? `$${amount.toFixed(2)}`
        : `AMD ${(amount * 390).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    return { kind, amount, price, label: shortPrice(price) };
  };
  return {
    monthly: amountsFor('monthly').map((a) => offer('monthly', a)),
    once: amountsFor('once').map((a) => offer('once', a)),
  };
}

type FakeStore = {
  state: FakeSupportState;
  badgeVisible: boolean;
  planStore: FakePlanStore;
  amount: number;
  collected: readonly LampStyleId[];
  offers: FakeOfferState;
  prices: FakePrices;
  outcome: FakeOutcome;
  restore: RestoreResult;
  /** How long the fake store "thinks" (0 in tests). */
  delayMs: number;
  setState: (state: FakeSupportState) => void;
  setBadgeVisible: (visible: boolean) => void;
};

export const FAKE_DEFAULTS = {
  state: 'none',
  badgeVisible: false,
  planStore: 'this',
  amount: 3,
  collected: COLLECTED,
  offers: 'ready',
  prices: 'usd',
  outcome: 'success',
  restore: 'nothing',
  delayMs: 700,
} as const satisfies Partial<FakeStore>;

/** In memory only: test data never stays on the phone. */
export const useFakeSupport = create<FakeStore>()((set) => ({
  ...FAKE_DEFAULTS,
  setState: (state) => set({ state }),
  setBadgeVisible: (badgeVisible) => set({ badgeVisible }),
}));

/** This phone's store; tests and the web fall back to Google. */
const phoneStore = (): SupportStore => storeForPlatform(Platform.OS) ?? 'google';
const otherStore = (store: SupportStore): SupportStore => (store === 'google' ? 'apple' : 'google');

const wait = (ms: number) =>
  ms > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms)) : Promise.resolve();

async function fakeBuy(offer: SupportOffer) {
  const s = useFakeSupport.getState();
  await wait(s.delayMs);
  if (s.outcome !== 'success') return { ok: false as const, error: s.outcome as PurchaseError };
  if (offer.kind === 'once') return { ok: true as const, value: { kind: offer.kind, lamp: null } };
  const running = s.state === 'active' || s.state === 'cancelled';
  const had = s.state === 'none' ? [] : s.collected;
  // A plan change gives no new lamp; new support gives the next one (if any is left).
  const lamp = running ? null : (nextLamp(had) as LampStyleId | null);
  useFakeSupport.setState({
    state: 'active',
    planStore: 'this',
    amount: offer.amount,
    collected: lamp ? [...had, lamp] : had,
  });
  return { ok: true as const, value: { kind: offer.kind, lamp } };
}

export const fakeSupportSource: SupportSource = {
  useInfo: () => {
    const s = useFakeSupport();
    const store = s.planStore === 'this' ? phoneStore() : otherStore(phoneStore());
    return fakeSupportInfo(s.state, today(), s.badgeVisible, {
      store,
      amount: s.amount,
      collected: s.collected,
    });
  },
  setBadgeVisible: (visible) => useFakeSupport.getState().setBadgeVisible(visible),
  useOffers: (): SupportOffers => {
    const offers = useFakeSupport((s) => s.offers);
    const prices = useFakeSupport((s) => s.prices);
    return offers === 'ready' ? { state: 'ready', ...fakeOffers(prices) } : { state: offers };
  },
  reloadOffers: () => {
    // The fake "comes back online" when asked again.
    if (useFakeSupport.getState().offers === 'offline')
      useFakeSupport.setState({ offers: 'ready' });
  },
  buy: fakeBuy,
  manage: () => Promise.resolve(true),
  restore: async () => {
    const s = useFakeSupport.getState();
    await wait(s.delayMs);
    return s.restore;
  },
};
