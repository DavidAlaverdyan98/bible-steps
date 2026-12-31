import { dailyActivity } from '@/domain/dailyGoal.ts';
import { applyResult, type ReviewDelta, type ReviewItem } from '@/domain/review.ts';
import { computeStreak } from '@/domain/streak.ts';
import { localDate, type LocalDate } from '@/domain/time.ts';
import { err, ok, type Result } from '@/lib/result';
import type { ServerState } from '@/state/schemas';

import type { ApiError, Backend, ResultPayload, SyncReply, SyncRequest } from './backend';

/* A fake sync function for tests. Like the real one it remembers each verdict (D13), counts
   accepted minutes per day, replays the streak and keeps the review queue (with change numbers,
   D64) with the domain code. Tests can take it
   offline, make it fail, hold a reply, or decide verdicts. */

type Status = 'accepted' | 'progress_only' | 'rejected';
type Verdict = SyncReply['verdicts'][number];

export function fakeSyncServer(today: LocalDate = localDate('2027-01-11')) {
  const verdicts = new Map<string, Verdict>();
  const completed = new Map<string, Set<string>>();
  const control = {
    requests: [] as SyncRequest[],
    /** Errors to answer with, one per call, before answering normally. */
    failures: [] as ApiError[],
    /** The server saves the batch, but the reply never reaches the phone. */
    loseNextReply: false,
    /** Answers wait until `release()` is called. */
    hold: false,
    decide: (_r: ResultPayload): Status => 'accepted',
    /** The flags of a result `decide` rejects (default: `locked`). */
    rejectFlags: (_r: ResultPayload): string[] => ['locked'],
    /** D101: results this server can't read. */
    unreadable: (_r: ResultPayload): boolean => false,
    /** D101: a server older than D101 refuses the whole upload (400) for one it can't read. */
    oldServer: false,
    /** When set, a lesson is `locked` (rejected) until the one before it in this list is done. */
    lessonOrder: null as string[] | null,
    /** Overrides the replayed streak (e.g. "the server corrects the streak"). */
    streak: null as ServerState['streak'] | null,
    refreshes: 0,
    refreshWorks: true,
    /** When set, a refresh fails with this instead (e.g. a rate limit). */
    refreshFailure: null as ApiError | null,
    goal: 10,
  };
  let waiting: (() => void)[] = [];
  let queue: ReviewItem[] = [];
  let rev = 0;
  const changedAt = new Map<string, number>();

  function review(cursor: number | undefined): ReviewDelta {
    if (cursor === undefined || cursor > rev) {
      return { cursor: rev, full: true, items: queue, deleted: [] };
    }
    const items = queue.filter((i) => (changedAt.get(i.exerciseId) ?? 0) > cursor);
    return { cursor: rev, full: false, items, deleted: [] };
  }

  function state(): ServerState {
    const accepted = [...verdicts.values()]
      .filter((v) => v.status === 'accepted')
      .map((v) => ({ localDate: localDate(v.localDate), minutes: v.minutes }));
    const days = dailyActivity(
      accepted,
      [{ from: localDate('2027-01-01'), minutes: control.goal }],
      [],
    );
    const replay = computeStreak(days, today);
    const streak = replay.ok
      ? { current: replay.value.current, longest: replay.value.longest, graceDays: 0 }
      : { current: 0, longest: 0, graceDays: 0 };
    const todayMinutes = days.find((d) => d.date === today)?.minutes ?? 0;
    return {
      serverTime: `${today}T10:00:00.000Z`,
      timeZone: 'Asia/Yerevan',
      today,
      dailyGoal: control.goal,
      todayMinutes,
      goalMetToday: todayMinutes >= control.goal,
      streak: control.streak ?? streak,
      days: days.map(({ studied: _studied, ...day }) => day),
      courses: [...completed].map(([courseId, ids]) => ({
        courseId,
        active: true,
        currentLessonId: null,
        completedLessonIds: [...ids].sort(),
      })),
    };
  }

  function lockedNow(r: ResultPayload): boolean {
    const order = control.lessonOrder;
    if (!order || !r.lessonId) return false;
    const at = order.indexOf(r.lessonId);
    const before = order[at - 1];
    return at > 0 && before !== undefined && !(completed.get(r.courseId)?.has(before) ?? false);
  }

  function judge(r: ResultPayload): Verdict {
    const seen = verdicts.get(r.clientResultId);
    if (seen) return seen;
    const locked = lockedNow(r);
    const status = locked ? 'rejected' : control.decide(r);
    const v: Verdict = {
      clientResultId: r.clientResultId,
      status,
      flags: locked ? ['locked'] : status === 'rejected' ? control.rejectFlags(r) : [],
      localDate: r.localDate,
      minutes: status === 'accepted' ? r.estMinutes : 0,
    };
    verdicts.set(r.clientResultId, v);
    if (status !== 'rejected' && r.lessonId) {
      completed.set(r.courseId, (completed.get(r.courseId) ?? new Set()).add(r.lessonId));
    }
    if (status !== 'rejected') {
      const before = new Map(queue.map((i) => [i.exerciseId, i]));
      queue = applyResult(queue, { ...r, localDate: localDate(r.localDate) });
      for (const i of queue) {
        if (JSON.stringify(before.get(i.exerciseId)) !== JSON.stringify(i)) {
          changedAt.set(i.exerciseId, ++rev);
        }
      }
    }
    return v;
  }

  const backend: Pick<Backend, 'sync' | 'refreshSession'> = {
    async sync(request): Promise<Result<SyncReply, ApiError>> {
      control.requests.push(request);
      if (control.hold) await new Promise<void>((resolve) => waiting.push(resolve));
      const failure = control.failures.shift();
      if (failure) return err(failure);
      const bad = request.results.filter((r) => control.unreadable(r));
      if (bad.length > 0 && control.oldServer) {
        return err({ kind: 'server', status: 400, code: 'invalid_request' });
      }
      // D101, like read_results.ts: later lessons of a bad one's course wait (not the redo).
      const deferred = request.results.filter(
        (r) =>
          !bad.includes(r) &&
          r.kind === 'lesson' &&
          bad.some(
            (b) =>
              b.kind === 'lesson' &&
              b.courseId === r.courseId &&
              b.lessonId !== r.lessonId &&
              r.finishedAt > b.finishedAt,
          ),
      );
      const verdictsOut = request.results
        .filter((r) => !bad.includes(r) && !deferred.includes(r))
        .map(judge);
      const reply = {
        verdicts: verdictsOut,
        ...(control.oldServer
          ? {}
          : {
              unreadable: bad.map((r) => r.clientResultId),
              deferred: deferred.map((r) => r.clientResultId),
            }),
        review: review(request.reviewCursor),
        state: state(),
      };
      if (control.loseNextReply) {
        control.loseNextReply = false;
        return err({ kind: 'offline' });
      }
      return ok(reply);
    },
    refreshSession() {
      control.refreshes++;
      if (control.refreshFailure) return Promise.resolve(err(control.refreshFailure));
      return Promise.resolve(
        control.refreshWorks ? ok(true as const) : err({ kind: 'unauthorized' as const }),
      );
    },
  };

  return {
    backend,
    control,
    /** Lets every held reply go. */
    release() {
      control.hold = false;
      const go = waiting;
      waiting = [];
      go.forEach((resolve) => resolve());
    },
    /** How many minutes the server counted on a day. */
    minutesOn: (date: string) => state().days.find((d) => d.date === date)?.minutes ?? 0,
  };
}
