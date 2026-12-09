import type { Response } from '@/domain/grading.ts';

/* Match pairs (R15): tap a left item, then its partner on the right. A right pair locks; a wrong
   pair shows briefly and is cleared. Each left item's first try is its answer, so a wrong try
   makes the exercise wrong (D26) even though every pair ends up matched. Right item r is the
   partner of left item r (lesson-file indices). */

export type MatchState = {
  /** The left item picked, waiting for its partner. */
  readonly left: number | null;
  /** Each left item's first right-hand try, or null before one. */
  readonly firstTry: readonly (number | null)[];
  readonly matched: readonly boolean[];
  /** A wrong pair on show; nothing can be picked until it is cleared. */
  readonly wrong: { readonly left: number; readonly right: number } | null;
};

export type MatchOutcome = 'matched' | 'wrong' | 'ignored';

export function startMatch(count: number): MatchState {
  return {
    left: null,
    firstTry: Array.from({ length: count }, () => null),
    matched: Array.from({ length: count }, () => false),
    wrong: null,
  };
}

/** Picks (or, tapped again, unpicks) a left item. Matched items and a wrong pair on show block it. */
export function pickLeft(s: MatchState, index: number): MatchState {
  if (s.wrong !== null || s.matched[index] !== false) return s;
  return { ...s, left: s.left === index ? null : index };
}

/** Pairs the picked left item with right item `right`. */
export function pickRight(
  s: MatchState,
  right: number,
): { state: MatchState; outcome: MatchOutcome } {
  const left = s.left;
  if (left === null || s.wrong !== null || s.matched[right] !== false) {
    return { state: s, outcome: 'ignored' };
  }
  const firstTry = s.firstTry.map((t, i) => (i === left && t === null ? right : t));
  if (right === left) {
    const matched = s.matched.map((m, i) => m || i === left);
    return { state: { ...s, left: null, firstTry, matched }, outcome: 'matched' };
  }
  return { state: { ...s, left: null, firstTry, wrong: { left, right } }, outcome: 'wrong' };
}

/** The wrong pair has been shown: back to picking. */
export function clearWrong(s: MatchState): MatchState {
  return s.wrong === null ? s : { ...s, wrong: null };
}

/** The answer to grade, once every pair is matched. */
export function matchResponse(s: MatchState): Response | null {
  if (!s.matched.every(Boolean)) return null;
  return { type: 'match_pairs', rightFor: s.firstTry.map((t, i) => t ?? i) };
}
