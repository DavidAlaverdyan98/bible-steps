import type { ChallengeSummary } from '@/api/challengesApi';
import { toPayload, type ApiError, type Backend, type SyncReply } from '@/api/backend';
import { SPLIT_CALL_LIMIT } from '@/domain/config.ts';
import {
  completedOnServer,
  nextHeldRetry,
  refusedForTimeOnly,
  toClose,
  toSend,
} from '@/domain/syncOrder.ts';
import type { SessionResult } from '@/domain/types.ts';
import { log } from '@/lib/log';
import { err, type Result } from '@/lib/result';
import type { createAccountStore } from '@/state/account';
import type { createProgressStore } from '@/state/progress';
import type { createServerStore, SyncProblem } from '@/state/server';

import { describe, problemOf, refusedUpload, retryable } from './syncProblem';

/* The phone's sync engine (docs/architecture.md, "The phone's sync engine"; R29, R31, D11–D13).
   One sync at a time; batches of 50, oldest first; after a network or server error it tries again
   later, waiting longer each time. The server, the stores, the clock, randomness and the timers
   are passed in, so tests control all of them. */

export type SyncDeps = {
  backend: Pick<Backend, 'sync' | 'refreshSession'>;
  stores: {
    account: ReturnType<typeof createAccountStore>;
    progress: ReturnType<typeof createProgressStore>;
    server: ReturnType<typeof createServerStore>;
  };
  now: () => Date;
  timeZone: () => string;
  appVersion: string;
  random: () => number;
  timers: { set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void };
  /** D78: captures the challenges revision before a sync call starts, to ignore stale replies. */
  challengesRevision?: () => number;
  /** D78: the challenge summaries of each reply, kept in memory only (never in the snapshot). */
  onChallenges?: (challenges: ChallengeSummary[], startedAtRevision?: number) => void;
  /** D100: whether the phone has a network that reaches the internet. Without it, offline is offline. */
  isOnline?: () => Promise<boolean>;
};

export type SyncOutcome = Result<SyncReply, ApiError>;

export type SyncEngine = {
  /** Syncs now and waits for it. During a sync, one more pass follows it (and this waits for that). */
  syncNow: () => Promise<SyncOutcome>;
  /** A trigger (lesson finished, app in front, network back): syncs without waiting. */
  request: () => void;
  /** Sign-out: forgets the planned retry. */
  reset: () => void;
};

/** At most 50 results per call (docs/architecture.md, "Sync API"). */
export const BATCH = 50;
export const MIN_RETRY_MS = 1_000;
export const MAX_RETRY_MS = 5 * 60_000;
/** A sync call that hasn't answered by then counts as offline, so one stalled request can't block
 * every later sync. (The Supabase client also gives up after 30 s.) */
export const SYNC_TIMEOUT_MS = 45_000;

/**
 * Exponential backoff with jitter: the n-th retry waits between half and all of 1 s × 2ⁿ, never
 * under 1 s or over 5 min. The jitter keeps many phones from retrying at the same moment.
 */
export function backoffDelay(attempt: number, random: () => number): number {
  const cap = Math.min(MAX_RETRY_MS, MIN_RETRY_MS * 2 ** attempt);
  return Math.max(MIN_RETRY_MS, Math.round(cap / 2 + random() * (cap / 2)));
}

export { problemOf };

export function createSyncEngine(deps: SyncDeps): SyncEngine {
  const { account, progress, server } = deps.stores;
  let running: Promise<SyncOutcome> | null = null;
  let queued: Promise<SyncOutcome> | null = null;
  let timer: unknown = null;
  let heldTimer: unknown = null;
  let attempt = 0;

  /** D101: what the server has completed, from this phone's verdicts and its last snapshot. */
  function completed() {
    const courses = server.getState().snapshot?.courses ?? [];
    return completedOnServer(
      progress.getState().results,
      courses.flatMap((c) => c.completedLessonIds),
    );
  }

  /** D101: closes held results the server already has the lesson of; returns what to send now. */
  function nextBatch(size: number): SessionResult[] {
    const done = completed();
    const closing = toClose(progress.getState().results, done);
    if (closing.length > 0) {
      log.warn(`Sync closed ${closing.length} held result(s): their lesson is saved (D101)`);
      progress.getState().closeResults(closing);
    }
    return toSend(progress.getState().results, {
      now: deps.now().toISOString(),
      appVersion: deps.appVersion,
      completed: done,
    }).slice(0, size);
  }

  function hold(batch: readonly SessionResult[], why = "the server couldn't read") {
    log.warn(`Sync held ${batch.length} result(s) ${why} (D101)`);
    progress.getState().holdResults(
      batch.map((r) => r.clientResultId),
      deps.now().toISOString(),
      deps.appVersion,
    );
  }

  /** Answers `offline` if `call` takes longer than SYNC_TIMEOUT_MS; a late answer is ignored. */
  function inTime<T>(call: Promise<Result<T, ApiError>>): Promise<Result<T, ApiError>> {
    return new Promise((resolve, reject) => {
      const guard = deps.timers.set(() => resolve(err({ kind: 'offline' })), SYNC_TIMEOUT_MS);
      call.then(
        (outcome) => {
          deps.timers.clear(guard);
          resolve(outcome);
        },
        (e: unknown) => {
          deps.timers.clear(guard);
          reject(e instanceof Error ? e : new Error('sync call failed'));
        },
      );
    });
  }

  /** Sends everything pending, 50 at a time. Results finished meanwhile wait for the next pass. */
  async function pass(): Promise<SyncOutcome> {
    const userId = account.getState().userId;
    // R27: nothing leaves the phone without an account and its consent.
    if (userId === null || !account.getState().checked || account.getState().consent !== 'none') {
      return err({ kind: 'unauthorized' });
    }
    // D18: lessons are saved as `local`; signed in with consent, all of this user's are sent (D63).
    progress.getState().markLocalPending(userId);
    let refreshed = false;
    // D101: after an old server refuses an upload, smaller uploads find the result it can't read.
    let size = BATCH;
    let refusals = 0;
    let last: SyncOutcome | null = null;
    for (;;) {
      // Signed out meanwhile (e.g. during a token refresh): send nothing more.
      if (
        !account.getState().checked ||
        account.getState().consent !== 'none' ||
        account.getState().userId !== userId
      )
        return err({ kind: 'unauthorized' });
      // D104: an existing account sends no results until Home's note about old lessons is read.
      const batch = account.getState().savedLessonsNote ? [] : nextBatch(size);
      // Nothing left to send after a reply: done. (The first call goes even when empty: it brings
      // the snapshot.)
      if (batch.length === 0 && last !== null) return last;
      const challengesRev = deps.challengesRevision?.();
      const reply = await inTime(
        deps.backend.sync({
          timeZone: deps.timeZone(),
          appVersion: deps.appVersion,
          results: batch.map(toPayload),
          // D64: only the review changes since the last sync; the whole queue the first time.
          reviewCursor: server.getState().review?.cursor,
        }),
      );
      if (!reply.ok) {
        // An expired token: refresh it once and try again.
        if (reply.error.kind === 'unauthorized' && !refreshed) {
          refreshed = true;
          const fresh = await inTime(deps.backend.refreshSession());
          if (fresh.ok) continue;
          // Only a session that is really gone stops here; offline or a rate limit retries later.
          return fresh.error.kind === 'unauthorized' ? reply : fresh;
        }
        if (refusedUpload(reply.error) && batch.length > 0) {
          refusals += 1;
          // D101: one result alone is the one; at the limit, the whole upload waits for its retry,
          // so the same upload is never sent again and again.
          if (refusals >= SPLIT_CALL_LIMIT) {
            hold(nextBatch(Number.POSITIVE_INFINITY));
            return reply;
          }
          if (batch.length === 1) {
            hold(batch);
            size = BATCH;
          } else {
            size = Math.ceil(batch.length / 2);
          }
          continue;
        }
        return reply;
      }
      // Signed out while the reply was on its way: it belongs to an account no longer here.
      if (account.getState().userId !== userId) return err({ kind: 'unauthorized' });
      // A token that expires between two batches gets its own refresh.
      refreshed = false;
      last = reply;
      // D10: a result refused only for its time (an older server) is held, never dropped.
      const timeOnly = new Set(
        reply.value.verdicts.filter(refusedForTimeOnly).map((v) => v.clientResultId),
      );
      if (timeOnly.size > 0) {
        hold(
          batch.filter((r) => timeOnly.has(r.clientResultId)),
          'refused for their time only',
        );
      }
      progress
        .getState()
        .applyVerdicts(reply.value.verdicts.filter((v) => !timeOnly.has(v.clientResultId)));
      const unreadable = new Set(reply.value.unreadable ?? []);
      if (unreadable.size > 0) hold(batch.filter((r) => unreadable.has(r.clientResultId)));
      progress.getState().prune(deps.now());
      if (reply.value.review) server.getState().saveReview(reply.value.review);
      const { challenges, ...snapshot } = reply.value.state;
      server.getState().saveSnapshot(snapshot, deps.now().toISOString());
      if (challenges) deps.onChallenges?.(challenges, challengesRev);
      // The server answered without judging anything sent (never loop on that). After an empty
      // call, look again: its snapshot may free results (D101: a lesson saved on another phone).
      if (batch.length > 0 && reply.value.verdicts.length + unreadable.size === 0) return reply;
    }
  }

  function scheduleRetry() {
    if (timer !== null) return;
    const delay = backoffDelay(attempt, deps.random);
    attempt += 1;
    timer = deps.timers.set(() => {
      timer = null;
      void syncNow();
    }, delay);
  }

  /** D101: while the app is open, a held result is retried when it is due. */
  function planHeldRetry() {
    if (heldTimer !== null) deps.timers.clear(heldTimer);
    heldTimer = null;
    const at = nextHeldRetry(progress.getState().results, deps.appVersion);
    if (at === null) return;
    const delay = Math.max(MIN_RETRY_MS, Date.parse(at) - deps.now().getTime());
    heldTimer = deps.timers.set(() => {
      heldTimer = null;
      void syncNow();
    }, delay);
  }

  function finished(outcome: SyncOutcome, problem: SyncProblem | null) {
    planHeldRetry();
    if (outcome.ok) {
      attempt = 0;
      if (timer !== null) deps.timers.clear(timer);
      timer = null;
      server.getState().setStatus('idle', null);
      return;
    }
    // D100: the results stay on the phone, waiting for the next sync that works.
    log.warn(`Sync stopped (${problem ?? 'unknown'}): ${describe(outcome.error)}`);
    if (retryable(outcome.error)) {
      scheduleRetry();
      server.getState().setStatus('waiting', problem);
    } else {
      server.getState().setStatus('idle', problem);
    }
  }

  function syncNow(): Promise<SyncOutcome> {
    if (running) {
      queued ??= running.then(() => {
        queued = null;
        return syncNow();
      });
      return queued;
    }
    server.getState().setStatus('syncing');
    running = pass()
      .catch((e: unknown) => {
        log.warn(`Sync failed unexpectedly: ${e instanceof Error ? e.name : 'unknown'}`);
        return err<ApiError>({ kind: 'server' });
      })
      .then(async (outcome) => {
        const problem = outcome.ok ? null : await problemOf(outcome.error, deps.isOnline);
        running = null;
        finished(outcome, problem);
        return outcome;
      });
    return running;
  }

  return {
    syncNow,
    request: () => void syncNow(),
    reset: () => {
      if (timer !== null) deps.timers.clear(timer);
      if (heldTimer !== null) deps.timers.clear(heldTimer);
      timer = null;
      heldTimer = null;
      attempt = 0;
      server.getState().setStatus('idle', null);
    },
  };
}
