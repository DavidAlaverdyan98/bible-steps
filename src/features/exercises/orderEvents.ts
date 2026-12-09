import type { Response } from '@/domain/grading.ts';

/* Put events in order (R15): tap items to build the sequence; tap a placed item to take it back.
   Items are lesson-file indices, and the file lists them in the right order. */

/** Adds an item at the end of the sequence (once). */
export function place(placed: readonly number[], item: number): readonly number[] {
  return placed.includes(item) ? placed : [...placed, item];
}

/** Takes a placed item back to the bank; the ones after it move up. */
export function takeBack(placed: readonly number[], item: number): readonly number[] {
  return placed.filter((p) => p !== item);
}

/** The answer to grade, once every item is placed. */
export function orderResponse(placed: readonly number[], count: number): Response | null {
  return placed.length === count ? { type: 'order_events', order: [...placed] } : null;
}

/** How a placed item looks: after Check, right or wrong for its position. */
export function placedState(item: number, position: number, checked: boolean) {
  if (!checked) return 'idle' as const;
  return item === position ? ('correct' as const) : ('wrong' as const);
}
