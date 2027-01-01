import { Platform } from 'react-native';
import { create } from 'zustand';

import { buildChannel } from '@/config/buildChannel';
import { env } from '@/config/env';
import { supportEnabled, supportStoreEnabled, testPaymentsOn } from '@/config/supportFlag';
import { heroLamp } from '@/domain/support.ts';
import { storeForPlatform } from '@/domain/supportOffers.ts';
import type { SupportStore } from '@/domain/supportPurchase.ts';
import { useAccount } from '@/state/account';
import { useLampChoice } from '@/state/lampChoice';
import { DEFAULT_LAMP_STYLE, LAMP_STYLES, type LampStyleId } from '@/ui/hero/lampStyles';

import { realSupportSource } from './appSupport';
import { testSupportSource } from './devSupport';
import { NO_SUPPORT, type SupportInfo, type SupportSource } from './supportSource';

/**
 * Development builds: the dev gallery's switches for support, this phone's store and the test
 * payment source, for this run only. Release builds ignore them.
 */
export const useSupportFlagOverride = create<{
  override: boolean | null;
  storeOverride: boolean | null;
  /** Development builds use the test payment source unless this is turned off. */
  fakeStore: boolean;
  set: (on: boolean | null) => void;
  setStore: (on: boolean | null) => void;
}>()((set) => ({
  override: null,
  storeOverride: null,
  fakeStore: true,
  set: (override) => set({ override }),
  setStore: (storeOverride) => set({ storeOverride }),
}));

/** Read once: the installed build's update channel never changes while the app runs. */
const CHANNEL = buildChannel();

const fakeFor = (devFakeStore: boolean) =>
  testPaymentsOn({
    isDev: __DEV__,
    devFakeStore,
    hasTestSource: testSupportSource !== null,
    buildChannel: CHANNEL,
    storeTest: env.storeTest,
  });

/**
 * D92, D106: whether the test payment source is in use: development builds (unless turned off) and
 * preview builds. store-test and production builds always use the real store (Metro leaves the
 * test source out of them, and their channel never allows it).
 */
export function usesFakeStore(): boolean {
  return fakeFor(useSupportFlagOverride.getState().fakeStore);
}

/** A React hook: whether the test payment source is in use. */
export function useFakeStore(): boolean {
  return useSupportFlagOverride((s) => fakeFor(s.fakeStore));
}

const test: SupportSource = testSupportSource ?? realSupportSource;
const pick = (): SupportSource => (usesFakeStore() ? test : realSupportSource);

/**
 * D92: the support data the app uses: the real store and server, or (development builds) the test
 * source. Both sources' hooks always run, so switching in the dev gallery keeps the hook order.
 */
export const supportSource: SupportSource = {
  useInfo: () => {
    const fake = useFakeStore();
    const a = test.useInfo();
    const b = realSupportSource.useInfo();
    return fake ? a : b;
  },
  useOffers: () => {
    const fake = useFakeStore();
    const a = test.useOffers();
    const b = realSupportSource.useOffers();
    return fake ? a : b;
  },
  setBadgeVisible: (visible) => pick().setBadgeVisible(visible),
  reloadOffers: () => pick().reloadOffers(),
  buy: (offer) => pick().buy(offer),
  restore: () => pick().restore(),
  manage: (store) => pick().manage(store),
};

export function useSupportEnabled(): boolean {
  const override = useSupportFlagOverride((s) => s.override);
  return supportEnabled(__DEV__, override);
}

/** The store that sells on this phone, or null where there is none (web). */
export function phoneStore(): SupportStore | null {
  return storeForPlatform(Platform.OS);
}

/**
 * D92: whether the support screens (support, confirm, thank-you) exist: support on, this phone's
 * store setting on, and someone signed in. Otherwise every route to them leads back.
 */
export function useSupportScreensOpen(): boolean {
  const enabled = useSupportEnabled();
  const storeOverride = useSupportFlagOverride((s) => s.storeOverride);
  const userId = useSignedInUserId();
  return enabled && userId !== null && supportStoreEnabled(phoneStore(), __DEV__, storeOverride);
}

/**
 * D104: signed out, whether Support would exist here (support on, this phone's store on). The
 * card then asks for an account first; no prices load without one.
 */
export function useSupportStoreOn(): boolean {
  const enabled = useSupportEnabled();
  const storeOverride = useSupportFlagOverride((s) => s.storeOverride);
  return enabled && supportStoreEnabled(phoneStore(), __DEV__, storeOverride);
}

/**
 * D92, D106: whether the Support card on Me opens Support: whenever the support screens exist.
 * The card no longer waits for the store's prices: if the store can't load them, the support
 * screen says so with "Try again".
 */
export function useSupportOffered(): boolean {
  return useSupportScreensOpen();
}

/** The signed-in user's account ID, or null when signed out or still asked for consent. */
function useSignedInUserId(): string | null {
  return useAccount((s) => (s.consent === 'none' ? s.userId : null));
}

/** Support info for the signed-in user. With support off (dev switch) or signed out: not a supporter. */
export function useSupportInfo(): SupportInfo {
  const enabled = useSupportEnabled();
  const userId = useSignedInUserId();
  const info = supportSource.useInfo();
  return enabled && userId !== null ? info : NO_SUPPORT;
}

const isLampId = (id: string): id is LampStyleId => LAMP_STYLES.some((style) => style.id === id);

/** The lamp every hero wears for the signed-in user (D92): the original unless chosen and owned. */
export function useHeroLamp(): LampStyleId {
  const enabled = useSupportEnabled();
  const userId = useSignedInUserId();
  const info = useSupportInfo();
  const chosen = useLampChoice((s) => (userId === null ? null : (s.byUser[userId] ?? null)));
  const lamp = heroLamp({ enabled, signedIn: userId !== null, chosen, collected: info.collected });
  return isLampId(lamp) ? lamp : DEFAULT_LAMP_STYLE;
}

/** Saves the lamp the signed-in user picked, on this phone only. */
export function chooseLamp(lampId: LampStyleId): void {
  const { consent, userId } = useAccount.getState();
  if (consent !== 'none' || userId === null) return;
  useLampChoice.getState().choose(userId, lampId);
}
