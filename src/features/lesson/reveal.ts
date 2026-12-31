/* S08: after Check, the answers that matter (the one chosen and the right one) must stay in view
   above the feedback sheet. All positions are in window coordinates (dp, y grows downward). */

export type Span = { top: number; bottom: number };

export type Reveal = {
  /** How far to scroll the exercise: positive moves the content up. */
  delta: number;
  /** False when the answers are taller than the space left: the sheet then says them in words. */
  fits: boolean;
};

/** Breathing room between the answers and the edges of the space left. */
export const REVEAL_MARGIN = 12;

/** The smallest span that holds every given span; null when there is none. */
export function unionOf(spans: readonly Span[]): Span | null {
  if (spans.length === 0) return null;
  return {
    top: Math.min(...spans.map((s) => s.top)),
    bottom: Math.max(...spans.map((s) => s.bottom)),
  };
}

/**
 * The scroll that brings `answers` into the part of the exercise the sheet leaves free: from the
 * top of the scroll area to the sheet's top (its hero included). It moves as little as it can; when
 * the answers can't fit, it shows their start.
 */
export function revealScroll(
  answers: Span,
  view: Span,
  sheetTop: number,
  margin = REVEAL_MARGIN,
): Reveal {
  const top = view.top;
  const bottom = Math.min(view.bottom, sheetTop);
  const fits = answers.bottom - answers.top + 2 * margin <= bottom - top;
  if (!fits || answers.top - margin < top) return { delta: answers.top - margin - top, fits };
  if (answers.bottom + margin > bottom) return { delta: answers.bottom + margin - bottom, fits };
  return { delta: 0, fits };
}
