import type { SupportStatus } from '@/domain/support.ts';
import type { LocalDate } from '@/domain/time.ts';
import type { LampStyleId } from '@/ui/hero/lampStyles';

/** D92: what the app knows about the signed-in user's support. Nobody else ever sees the amount. */
export type SupportInfo = {
  status: SupportStatus;
  /** Monthly support: the amount the user chose. Null without a running plan. */
  plan: { amount: number; currency: string } | null;
  /** Lamps collected, oldest first (month 1 first). The original is always theirs and not listed. */
  collected: readonly LampStyleId[];
  /** Active: when the next lamp arrives. */
  nextLampOn: LocalDate | null;
  /** Cancelled, still in the paid period: the day support ends. */
  endsOn: LocalDate | null;
  /** "Show my badge to others" (off by default). The user always sees their own badge. */
  badgeVisible: boolean;
};

/**
 * D92: the one interface the screens use for support data. A fake for now
 * (`fakeSupportSource.ts`); Step 4f swaps in the real one in `appSupport.ts`.
 */
export type SupportSource = {
  /** A React hook: the current support info, re-rendering when it changes. */
  useInfo: () => SupportInfo;
  setBadgeVisible: (visible: boolean) => void;
};

/** Not a supporter: what everyone without an account, or with the flag off, has. */
export const NO_SUPPORT: SupportInfo = {
  status: 'none',
  plan: null,
  collected: [],
  nextLampOn: null,
  endsOn: null,
  badgeVisible: false,
};
