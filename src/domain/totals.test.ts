import { lifetimeTotals, previewTotals, type LifetimeTotals } from './totals.ts';
import { localDate as d } from './time.ts';
import type { SessionResult } from './types.ts';

const day = (date: string, minutes: number, sessions: number) => ({
  date: d(date),
  minutes,
  sessions,
});

type R = Pick<SessionResult, 'kind' | 'lessonId' | 'localDate' | 'estMinutes' | 'sync'>;
const lesson = (id: string, date: string, minutes: number, sync: R['sync'] = 'pending'): R => ({
  kind: 'lesson',
  lessonId: id,
  localDate: d(date),
  estMinutes: minutes,
  sync,
});
const practice = (date: string, minutes: number, sync: R['sync'] = 'pending'): R => ({
  kind: 'practice',
  lessonId: null,
  localDate: d(date),
  estMinutes: minutes,
  sync,
});

describe('lifetimeTotals (the server)', () => {
  it('D86: counts every official day, not only the recent ones in the reply', () => {
    const days = [day('2026-01-05', 12, 2), day('2026-06-01', 7, 1), day('2026-12-19', 4, 1)];
    expect(lifetimeTotals(days, ['a', 'b', 'c'], 9)).toEqual({
      lessons: 3,
      minutes: 23,
      bestStreak: 9,
      firstDay: d('2026-01-05'),
    });
  });

  it('D86: counts each finished lesson once, however often it was repeated', () => {
    expect(lifetimeTotals([], ['a', 'a', 'b'], 0).lessons).toBe(2);
  });

  it('D86: the first day is the first one with a session; protected empty days are skipped', () => {
    const days = [day('2026-03-01', 0, 0), day('2026-03-02', 5, 1)];
    expect(lifetimeTotals(days, [], 1).firstDay).toBe(d('2026-03-02'));
  });

  it('D86: nothing learned yet: zeros and no first day', () => {
    expect(lifetimeTotals([], [], 0)).toEqual({
      lessons: 0,
      minutes: 0,
      bestStreak: 0,
      firstDay: null,
    });
  });
});

describe('previewTotals (the phone)', () => {
  const official: LifetimeTotals = {
    lessons: 2,
    minutes: 30,
    bestStreak: 4,
    firstDay: d('2026-02-01'),
  };

  it('R29, D86: adds only results the server has not judged yet', () => {
    const results = [
      lesson('a', '2026-12-18', 5, 'accepted'),
      lesson('c', '2026-12-19', 6),
      practice('2026-12-19', 3, 'local'),
    ];
    expect(previewTotals(official, results, new Set(['a', 'b']), 4)).toEqual({
      lessons: 3,
      minutes: 39,
      bestStreak: 4,
      firstDay: d('2026-02-01'),
    });
  });

  it('R29, D86: a repeated lesson adds minutes but not another lesson', () => {
    const totals = previewTotals(official, [lesson('a', '2026-12-19', 5)], new Set(['a']), 4);
    expect(totals.lessons).toBe(2);
    expect(totals.minutes).toBe(35);
  });

  it("R29, D86: the best streak follows the phone's preview when it is longer", () => {
    expect(previewTotals(official, [], new Set(), 6).bestStreak).toBe(6);
    expect(previewTotals(official, [], new Set(), 1).bestStreak).toBe(4);
  });

  it('D86: without an account, every result on the phone counts', () => {
    const results = [
      lesson('a', '2026-12-10', 5, 'local'),
      lesson('a', '2026-12-11', 5, 'local'),
      practice('2026-12-12', 2, 'local'),
    ];
    expect(previewTotals(null, results, new Set(), 3)).toEqual({
      lessons: 1,
      minutes: 12,
      bestStreak: 3,
      firstDay: d('2026-12-10'),
    });
  });

  it('D86: an unsent result from before the first official day moves the first day back', () => {
    const totals = previewTotals(official, [practice('2026-01-20', 2)], new Set(), 4);
    expect(totals.firstDay).toBe(d('2026-01-20'));
  });
});
