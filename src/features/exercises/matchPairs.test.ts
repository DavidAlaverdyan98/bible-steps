import { grade } from '@/domain/grading.ts';
import type { MatchPairs } from '@/domain/types.ts';

import { clearWrong, matchResponse, pickLeft, pickRight, startMatch } from './matchPairs';

const exercise: MatchPairs = {
  id: 'fc-1-01-e1',
  type: 'match_pairs',
  prompt: 'Match the made-up pairs.',
  pairs: [
    { left: 'Ant', right: 'Small' },
    { left: 'Bear', right: 'Big' },
    { left: 'Cat', right: 'Quiet' },
  ],
  explain: 'E',
};

/** Picks left `l`, then right `r`. */
const pair = (s: ReturnType<typeof startMatch>, l: number, r: number) =>
  pickRight(pickLeft(s, l), r);

describe('match pairs', () => {
  it('R15: every pair right on the first try is graded right', () => {
    let s = startMatch(3);
    for (const i of [2, 0, 1]) {
      const r = pair(s, i, i);
      expect(r.outcome).toBe('matched');
      s = r.state;
    }
    expect(s.matched).toEqual([true, true, true]);
    const response = matchResponse(s);
    expect(response).not.toBeNull();
    expect(response && grade(exercise, response)).toBe(true);
  });

  it('R15, D26: a wrong pair is shown, then cleared; the exercise then counts as wrong', () => {
    let r = pair(startMatch(3), 0, 1);
    expect(r.outcome).toBe('wrong');
    expect(r.state.wrong).toEqual({ left: 0, right: 1 });
    // Nothing else can be picked while the wrong pair shows.
    expect(pickLeft(r.state, 2)).toBe(r.state);
    let s = clearWrong(r.state);
    expect([s.wrong, s.left, s.matched]).toEqual([null, null, [false, false, false]]);
    for (const i of [0, 1, 2]) {
      r = pair(s, i, i);
      s = r.state;
    }
    // All pairs end up matched, but the first try of Ant was wrong.
    const response = matchResponse(s);
    expect(response).toEqual({ type: 'match_pairs', rightFor: [1, 1, 2] });
    expect(response && grade(exercise, response)).toBe(false);
  });

  it('R15: no answer until every pair is matched; matched items can no longer be picked', () => {
    const s = pair(startMatch(3), 1, 1).state;
    expect(matchResponse(s)).toBeNull();
    expect(pickLeft(s, 1)).toBe(s);
    expect(pair(s, 0, 1).outcome).toBe('ignored');
  });

  it('R15: a right item does nothing until a left item is picked; tapping a left again unpicks it', () => {
    const s = startMatch(3);
    expect(pickRight(s, 0)).toEqual({ state: s, outcome: 'ignored' });
    expect(pickLeft(pickLeft(s, 0), 0).left).toBeNull();
    expect(pickLeft(pickLeft(s, 0), 1).left).toBe(1);
  });
});
