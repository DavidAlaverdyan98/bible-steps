import { create } from 'zustand';

import { supportEnabled } from '@/config/supportFlag';
import { heroLamp } from '@/domain/support.ts';
import { useAccount } from '@/state/account';
import { useLampChoice } from '@/state/lampChoice';
import { DEFAULT_LAMP_STYLE, LAMP_STYLES, type LampStyleId } from '@/ui/hero/lampStyles';

import { fakeSupportSource } from './fakeSupportSource';
import { NO_SUPPORT, type SupportInfo, type SupportSource } from './supportSource';

/** D92: the support data the app uses. Step 4f replaces the fake with the real source here. */
export const supportSource: SupportSource = fakeSupportSource;

/** Development builds: the dev gallery's override of the support flag, for this run only. */
export const useSupportFlagOverride = create<{
  override: boolean | null;
  set: (on: boolean | null) => void;
}>()((set) => ({ override: null, set: (override) => set({ override }) }));

export function useSupportEnabled(): boolean {
  const override = useSupportFlagOverride((s) => s.override);
  return supportEnabled(__DEV__, override);
}

/** The signed-in user's account ID, or null when signed out or still asked for consent. */
function useSignedInUserId(): string | null {
  return useAccount((s) => (s.consent === 'none' ? s.userId : null));
}

/** Support info for the signed-in user. With the flag off or signed out: not a supporter. */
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
