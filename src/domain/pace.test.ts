import {
  LESSON_SECONDS_PER_EXERCISE,
  MAX_LESSONS_PER_HOUR,
  PRACTICE_SECONDS_PER_ITEM,
} from './config.ts';
import { counted, forecast, minSeconds, tooFast } from './pace.ts';
import type { SessionResult } from './types.ts';

type R = Pick<SessionResult, 'kind' | 'startedAt' | 'finishedAt' | 'exerciseCount' | 'sync'>;

const at = (minute: number) => new Date(Date.UTC(2027, 0, 11, 8, minute)).toISOString();
const later = (iso: string, seconds: number) =>
  new Date(Date.parse(iso) + seconds * 1000).toISOString();

/** A result that took `seconds`, finished at minute `minute` of 08:00 UTC. */
const r = (seconds: number, minute = 0, more: Partial<R> = {}): R & { id: string } => {
  const finishedAt = more.finishedAt ?? at(minute);
  return {
    id: `${minute}-${seconds}`,
    kind: 'lesson',
    exerciseCount: 6,
    sync: 'pending',
    finishedAt,
    startedAt: later(finishedAt, -seconds),
    ...more,
  };
};

describe('pace: the minimum time and what the server will count (R30, D10, D71)', () => {
  it('R30, D10: a lesson needs 5 seconds per exercise; Practice stays at 5 seconds per item', () => {
    expect(LESSON_SECONDS_PER_EXERCISE).toBe(5);
    expect(PRACTICE_SECONDS_PER_ITEM).toBe(5);
    expect(minSeconds('lesson', 6)).toBe(30);
    expect(minSeconds('practice', 12)).toBe(60);
  });

  it('R30, D10: 6 exercises in just under 30 seconds is too fast; exactly 30 is enough', () => {
    const start = at(0);
    expect(
      tooFast({
        kind: 'lesson',
        exerciseCount: 6,
        startedAt: start,
        finishedAt: later(start, 29.999),
      }),
    ).toBe(true);
    expect(
      tooFast({ kind: 'lesson', exerciseCount: 6, startedAt: start, finishedAt: later(start, 30) }),
    ).toBe(false);
  });

  it('R30: the lessons from the bug report (6 in 59 s and 81 s, 7 in 64 s) now count', () => {
    expect(tooFast(r(59))).toBe(false);
    expect(tooFast(r(81))).toBe(false);
    expect(tooFast(r(64, 0, { exerciseCount: 7 }))).toBe(false);
  });

  it('D10: Practice under 5 seconds per item is too fast', () => {
    expect(tooFast(r(59, 0, { kind: 'practice', exerciseCount: 12 }))).toBe(true);
    expect(tooFast(r(60, 0, { kind: 'practice', exerciseCount: 12 }))).toBe(false);
  });

  it('D52: unreadable times are never "too fast" here (the server rejects them)', () => {
    expect(tooFast({ ...r(10), startedAt: 'garbage' })).toBe(false);
  });

  it('D71: an unsent result that is too fast is forecast as not counted', () => {
    const quick = r(29);
    const fine = r(30, 1);
    expect(forecast([quick, fine])).toEqual(
      new Map([
        [quick, ['too_fast']],
        [fine, []],
      ]),
    );
    expect(counted([quick, fine])).toEqual([fine]);
  });

  it("D71: the server's verdict wins once it is in", () => {
    const quickButAccepted = r(10, 0, { sync: 'accepted' });
    const slowButNotCounted = r(300, 1, { sync: 'progress_only' });
    const refused = r(300, 2, { sync: 'rejected' });
    expect(counted([quickButAccepted, slowButNotCounted, refused])).toEqual([quickButAccepted]);
  });

  it('R30, D51: the 11th lesson within an hour (accepted or unsent) is forecast as rate_limit', () => {
    const ten = Array.from({ length: MAX_LESSONS_PER_HOUR }, (_, i) =>
      r(120, i * 5, { sync: i < 4 ? 'accepted' : 'pending' }),
    );
    const eleventh = r(120, 50);
    expect(forecast([eleventh, ...ten]).get(eleventh)).toEqual(['rate_limit']);
    expect(counted([...ten, eleventh])).toEqual(ten);
    // An hour and a second after the first one it counts again.
    const afterAnHour = r(120, 0, {
      finishedAt: new Date(Date.parse(at(60)) + 1000).toISOString(),
    });
    expect(forecast([...ten, afterAnHour]).get(afterAnHour)).toEqual([]);
  });

  it('D10: too-fast or refused lessons and Practice sessions are not in the lessons hourly count', () => {
    const quick = Array.from({ length: MAX_LESSONS_PER_HOUR }, (_, i) => r(5, i));
    const practice = Array.from({ length: MAX_LESSONS_PER_HOUR }, (_, i) =>
      r(120, i, { kind: 'practice', exerciseCount: 6 }),
    );
    const next = r(120, 20);
    expect(forecast([...quick, ...practice, next]).get(next)).toEqual([]);
  });

  it('D71: results saved without times (old shapes) are not checked', () => {
    const bare = { sync: 'local' as const };
    expect(counted([bare])).toEqual([bare]);
  });
});
