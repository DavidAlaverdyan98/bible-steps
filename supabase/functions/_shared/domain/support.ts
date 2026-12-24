// GENERATED – do not edit. Copied from src/domain/support.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { diffDays, type LocalDate } from './time.ts';

/**
 * D92: optional support. Who counts as a supporter, what Me and My lamps show, and which lamp the
 * hero wears. The data comes from a support source (fake until Step 4f); these rules only decide.
 */

/**
 * none: never supported. active: monthly support running. cancelled: cancelled, still in the paid
 * period (counts as active until it ends). ended: the paid period is over.
 */
export type SupportStatus = 'none' | 'active' | 'cancelled' | 'ended';

/** The original lamp: every hero wears it unless a supporter chose another one they collected. */
export const ORIGINAL_LAMP = 'original';

/** Active, or cancelled but still in the paid period: the badge, the plan and "Manage or cancel". */
export function isActiveSupporter(status: SupportStatus): boolean {
  return status === 'active' || status === 'cancelled';
}

/** "Support Bible Steps" on Me: for someone who isn't (or no longer is) a supporter. */
export function showsSupportRow(status: SupportStatus): boolean {
  return status === 'none' || status === 'ended';
}

/**
 * Before deleting the account: warn that deleting doesn't stop a plan that will renew (active,
 * not cancelled). The store keeps charging until it is cancelled there.
 */
export function warnsBeforeDelete(status: SupportStatus): boolean {
  return status === 'active';
}

export type HeroLampInput = {
  /** The support flag (src/config/supportFlag.ts). */
  enabled: boolean;
  signedIn: boolean;
  /** The lamp this account chose on this phone, if any. */
  chosen: string | null;
  /** Lamps this account collected (the original is always theirs). */
  collected: readonly string[];
};

/**
 * The lamp the hero wears for the signed-in user. The original unless the flag is on, someone is
 * signed in and the lamp they chose is one they collected (kept after support ends).
 */
export function heroLamp({ enabled, signedIn, chosen, collected }: HeroLampInput): string {
  if (!enabled || !signedIn || chosen === null) return ORIGINAL_LAMP;
  return collected.includes(chosen) ? chosen : ORIGINAL_LAMP;
}

/** Whole days from today until `date`, never below zero ("Next lamp · In 12 days"). */
export function daysUntil(date: LocalDate, today: LocalDate): number {
  return Math.max(0, diffDays(today, date));
}
