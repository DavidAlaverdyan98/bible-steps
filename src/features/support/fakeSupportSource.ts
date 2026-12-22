import { create } from 'zustand';

import { addDays, type LocalDate } from '@/domain/time.ts';
import { today } from '@/lib/clock';

import { NO_SUPPORT, type SupportInfo, type SupportSource } from './supportSource';

/** D92: test data only, until Step 4f. Chosen in the dev gallery; "not a supporter" by default. */
export const FAKE_SUPPORT_STATES = ['none', 'active', 'cancelled', 'ended'] as const;
export type FakeSupportState = (typeof FAKE_SUPPORT_STATES)[number];

const PLAN = { amount: 3, currency: 'USD' } as const;
const COLLECTED = ['pomegranate', 'apricot', 'sevan'] as const;
/** The next lamp, or the end of the paid period, is this many days away. */
const DAYS_LEFT = 12;

/** The fake support info for one state, as of `day`. */
export function fakeSupportInfo(
  state: FakeSupportState,
  day: LocalDate,
  badgeVisible: boolean,
): SupportInfo {
  switch (state) {
    case 'none':
      return NO_SUPPORT;
    case 'active':
      return {
        status: 'active',
        plan: PLAN,
        collected: COLLECTED,
        nextLampOn: addDays(day, DAYS_LEFT),
        endsOn: null,
        badgeVisible,
      };
    case 'cancelled':
      return {
        status: 'cancelled',
        plan: PLAN,
        collected: COLLECTED,
        nextLampOn: null,
        endsOn: addDays(day, DAYS_LEFT),
        badgeVisible,
      };
    case 'ended':
      return { ...NO_SUPPORT, status: 'ended', collected: COLLECTED };
  }
}

type FakeStore = {
  state: FakeSupportState;
  badgeVisible: boolean;
  setState: (state: FakeSupportState) => void;
  setBadgeVisible: (visible: boolean) => void;
};

/** In memory only: test data never stays on the phone. */
export const useFakeSupport = create<FakeStore>()((set) => ({
  state: 'none',
  badgeVisible: false,
  setState: (state) => set({ state }),
  setBadgeVisible: (badgeVisible) => set({ badgeVisible }),
}));

export const fakeSupportSource: SupportSource = {
  useInfo: () => {
    const state = useFakeSupport((s) => s.state);
    const badgeVisible = useFakeSupport((s) => s.badgeVisible);
    return fakeSupportInfo(state, today(), badgeVisible);
  },
  setBadgeVisible: (visible) => useFakeSupport.getState().setBadgeVisible(visible),
};
