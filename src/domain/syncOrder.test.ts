import {
  completedOnServer,
  heldRetryDue,
  lessonToRedo,
  markHeld,
  nextHeldRetry,
  toClose,
  toSend,
  waitingOnPhone,
  type Sendable,
} from './syncOrder.ts';
import type { Held, SyncState } from './types.ts';

const V1 = '1.0.0';
const NOW = '2027-01-11T12:00:00.000Z';
const hoursBefore = (h: number) => new Date(Date.parse(NOW) - h * 3_600_000).toISOString();

const held = (tries: number, lastTry = NOW, appVersion = V1): Held => ({
  appVersion,
  lastTry,
  tries,
});

/** A result finished `minute` minutes after 08:00. */
function r(
  id: string,
  minute: number,
  more: Partial<Sendable> & { sync?: SyncState } = {},
): Sendable {
  return {
    clientResultId: id,
    kind: 'lesson',
    courseId: 'simple-bible',
    lessonId: `sb-1-0${minute}`,
    finishedAt: `2027-01-11T08:${String(minute).padStart(2, '0')}:00.000Z`,
    sync: 'pending',
    ...more,
  };
}

const ids = (list: readonly Sendable[]) => list.map((x) => x.clientResultId);
const ctx = (completed: Iterable<string> = []) => ({
  now: NOW,
  appVersion: V1,
  completed: new Set(completed),
});

describe('D101: one refused result never blocks the others', () => {
  it('D101: everything waiting is sent oldest first; judged and local results are not', () => {
    const list = [
      r('b', 2),
      r('a', 1),
      r('c', 3, { sync: 'accepted' }),
      r('d', 4, { sync: 'local' }),
    ];
    expect(ids(toSend(list, ctx()))).toEqual(['a', 'b']);
  });

  it('D101: a held result waits for its retry: 6 hours, then a day, at once after an update', () => {
    expect(heldRetryDue(held(1, hoursBefore(5)), NOW, V1)).toBe(false);
    expect(heldRetryDue(held(1, hoursBefore(6)), NOW, V1)).toBe(true);
    expect(heldRetryDue(held(2, hoursBefore(23)), NOW, V1)).toBe(false);
    expect(heldRetryDue(held(2, hoursBefore(24)), NOW, V1)).toBe(true);
    expect(heldRetryDue(held(2, NOW), NOW, '1.0.1')).toBe(true);
    const list = [
      r('a', 1, { held: held(1, hoursBefore(1)) }),
      r('b', 2, { kind: 'practice', lessonId: null }),
    ];
    expect(ids(toSend(list, ctx()))).toEqual(['b']);
    expect(ids(toSend(list, { ...ctx(), now: hoursBefore(-6) }))).toEqual(['a', 'b']);
  });

  it('D101: the next retry time, for a timer while the app is open', () => {
    expect(nextHeldRetry([r('a', 1)], V1)).toBeNull();
    expect(
      nextHeldRetry(
        [
          r('a', 1, { held: held(2, hoursBefore(1)) }),
          r('b', 2, { held: held(1, hoursBefore(1)) }),
        ],
        V1,
      ),
    ).toBe(hoursBefore(-5));
    // Held by an older app version: due now.
    expect(nextHeldRetry([r('a', 1, { held: held(1, NOW, '0.9.0') })], V1)).toBe(NOW);
    // Judged results never wait.
    expect(nextHeldRetry([r('a', 1, { sync: 'accepted', held: held(1) })], V1)).toBeNull();
  });

  it('D101: later lessons of the same course wait behind a held lesson; Practice and other courses do not', () => {
    const list = [
      r('held', 1, { held: held(1) }),
      r('l2', 2),
      r('l3', 3),
      r('l4', 4),
      r('practice', 5, { kind: 'practice', lessonId: null }),
      r('other', 6, { courseId: 'deeper-bible', lessonId: 'db-1-01' }),
      r('before', 0, { lessonId: 'sb-0-99' }),
    ];
    expect(ids(toSend(list, ctx()))).toEqual(['before', 'practice', 'other']);
    expect([...waitingOnPhone(list, new Set())].sort()).toEqual(['held', 'l2', 'l3', 'l4']);
  });

  it('D101: a held lesson due for retry goes alone ahead of the lessons behind it', () => {
    const list = [r('held', 1, { held: held(1, hoursBefore(7)) }), r('l2', 2)];
    expect(ids(toSend(list, ctx()))).toEqual(['held']);
  });

  it('D101: the same lesson done again is sent; once the server has it, the rest follow and the held one closes', () => {
    const redo = r('redo', 9, { lessonId: 'sb-1-01' });
    const list = [r('held', 1, { held: held(2) }), r('l2', 2), r('l3', 3), redo];
    expect(ids(toSend(list, ctx()))).toEqual(['redo']);
    expect(toClose(list, new Set())).toEqual([]);
    // The redo was accepted: the server has sb-1-01.
    const after = list.map((x) =>
      x.clientResultId === 'redo' ? { ...x, sync: 'accepted' as const } : x,
    );
    const completed = completedOnServer(after, []);
    expect(completed.has('sb-1-01')).toBe(true);
    expect(toClose(after, completed)).toEqual(['held']);
    expect(ids(toSend(after, ctx(completed)))).toEqual(['l2', 'l3']);
  });

  it('D101: another phone completing the lesson also closes the held one and frees the rest', () => {
    const list = [r('held', 1, { held: held(1) }), r('l2', 2)];
    const completed = completedOnServer(list, ['sb-1-01']);
    expect(toClose(list, completed)).toEqual(['held']);
    expect(ids(toSend(list, ctx(completed)))).toEqual(['l2']);
  });

  it('D101: a held result is never closed by its own lesson ID being unknown; Practice never closes', () => {
    const practice = r('p', 1, { kind: 'practice', lessonId: null, held: held(3) });
    expect(toClose([practice], new Set(['sb-1-01']))).toEqual([]);
  });

  it('D101: Me asks to redo a lesson only after its first retry was refused too', () => {
    expect(lessonToRedo([r('held', 1, { held: held(1) })], new Set())).toBeNull();
    const second = r('second', 3, { lessonId: 'sb-1-03', held: held(2) });
    const first = r('first', 2, { lessonId: 'sb-1-02', held: held(4) });
    expect(lessonToRedo([second, first], new Set())?.clientResultId).toBe('first');
    expect(lessonToRedo([first], new Set(['sb-1-02']))).toBeNull();
    expect(
      lessonToRedo([r('p', 1, { kind: 'practice', lessonId: null, held: held(5) })], new Set()),
    ).toBeNull();
  });

  it('D101: holding counts the tries and remembers the app version and the time', () => {
    const once = markHeld(r('a', 1), NOW, V1);
    expect(once.held).toEqual({ appVersion: V1, lastTry: NOW, tries: 1 });
    const twice = markHeld(once, hoursBefore(-6), '1.0.1');
    expect(twice.held).toEqual({ appVersion: '1.0.1', lastTry: hoursBefore(-6), tries: 2 });
    expect(twice.sync).toBe('pending');
  });
});
