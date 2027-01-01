import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import {
  claimedBy,
  fromOtherAccounts,
  keptAfterAccountEnds,
  visibleTo,
} from '@/domain/ownership.ts';
import { keepResult } from '@/domain/preview.ts';
import { retireResult } from '@/domain/retiredLessons.ts';
import { markHeld } from '@/domain/syncOrder.ts';
import type { SessionResult } from '@/domain/types.ts';
import type { KeyValue } from '@/data/keyValue';
import { deviceKeyValue, jsonStorage, progressWriter } from '@/data/storage';
import { log } from '@/lib/log';

import { reportHydration } from './hydrationErrors';

import { RejectedNoteSchema, SessionResultSchema, type RejectedNote } from './schemas';

/* Finished lessons (D31). Results are only ever added; Home computes everything from them. */

export type ProgressData = {
  results: SessionResult[];
  /** D11, D61: results the server refused (removed from `results`), newest last, at most 20. */
  rejected: RejectedNote[];
};

/** D61: how many refused results are remembered for Me. */
export const MAX_REJECTED_NOTES = 20;

/** What the server decided about one result (docs/architecture.md, "Sync API"). */
export type Verdict = {
  clientResultId: string;
  status: 'accepted' | 'progress_only' | 'rejected';
  flags: string[];
};

export type Progress = ProgressData & {
  /** Saves a finished session. A result already saved (same clientResultId) is ignored. */
  addResult: (result: SessionResult) => void;
  /** Deletes every result (Me → reset progress, and tests). */
  resetAll: () => void;
  /**
   * D18, D104: results saved without an account are claimed by `userId` and, while `local`, sent
   * under it; D63: never those kept from another account.
   */
  markLocalPending: (userId: string) => void;
  /** D63: `userId`'s account ended here: its unsent results stay, marked as its own; the rest go. */
  endAccount: (userId: string) => void;
  /** D63: deletes the unsent results kept from accounts other than `userId`. */
  deleteFromOtherAccounts: (userId: string) => void;
  /**
   * R29: saves each server verdict on its result (unknown IDs are ignored). D11: a `rejected` result
   * is removed, so its minutes and unlock go away; a short note of it is kept (D61).
   */
  applyVerdicts: (verdicts: Verdict[]) => void;
  /** Results waiting to be sent, oldest first. */
  pendingResults: () => SessionResult[];
  /** D101: the server couldn't read these: they stay waiting, marked held, one more try counted. */
  holdResults: (ids: readonly string[], now: string, appVersion: string) => void;
  /**
   * D101: held results the server already has the lesson of (done again, or on another phone):
   * removed, never counted, so the lesson counts once.
   */
  closeResults: (ids: readonly string[]) => void;
  /** D60: drops synced results older than 60 days (the server has them); never unsent ones. */
  prune: (now: Date) => void;
};

export const PROGRESS_VERSION = 2;

/**
 * Version 0 is anything saved before versions were set: results get the fields added since then
 * (`sync` is 'local' in Step 1). Version 1 is anything saved before the 50 old lessons were
 * replaced: their results move to the retired ID, once (D94). Nothing is dropped here;
 * `mergeProgress` checks each result.
 */
export function migrateProgress(saved: unknown, version: number): unknown {
  if (version >= PROGRESS_VERSION || typeof saved !== 'object' || saved === null) return saved;
  const v1 =
    version >= 1
      ? saved
      : {
          rejected: [],
          results: resultsOf(saved).map((r: unknown) => ({ sync: 'local', ...(r as object) })),
        };
  const results = resultsOf(v1).map((r) => {
    const parsed = SessionResultSchema.safeParse(r);
    return parsed.success ? retireResult(parsed.data) : r;
  });
  return { ...(v1 as object), results };
}

function resultsOf(saved: unknown): unknown[] {
  const results: unknown = (saved as { results?: unknown }).results;
  return Array.isArray(results) ? results : [];
}

/** D43: a saved result that fails the check is dropped; the rest are kept. */
export function mergeProgress(saved: unknown, current: Progress): Progress {
  if (saved === undefined) return current;
  const raw: unknown =
    typeof saved === 'object' && saved !== null ? (saved as ProgressData).results : null;
  if (!Array.isArray(raw)) {
    log.warn('Saved progress failed the check; starting empty (D43)');
    return current;
  }
  const results: SessionResult[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const parsed = SessionResultSchema.safeParse(item);
    // D13: each result counts once, even if a damaged snapshot holds it twice.
    if (parsed.success && !seen.has(parsed.data.clientResultId)) {
      seen.add(parsed.data.clientResultId);
      results.push(parsed.data);
    }
  }
  const dropped = raw.length - results.length;
  if (dropped > 0) log.warn(`Dropped ${dropped} saved result(s) that failed the check (D43)`);
  // Saved before notes existed (Task 2.7), or damaged: no notes.
  const notes = z
    .array(RejectedNoteSchema)
    .safeParse((saved as { rejected?: unknown }).rejected ?? []);
  return { ...current, results, rejected: notes.success ? notes.data : [] };
}

/**
 * Call its actions only after it has loaded (the splash screen waits for that): a write before
 * would replace the saved data.
 *
 * A progress store saved in `kv`. The app uses one; tests make fresh ones to simulate a restart. */
export function createProgressStore(kv: KeyValue) {
  const { disk, storage } = progressWriter(kv);
  const store = create<Progress>()(
    persist(
      (set, get) => ({
        results: [],
        rejected: [],
        markLocalPending: (userId) =>
          set((s) => {
            const claimed = claimedBy(s.results, userId);
            const mine = new Set(visibleTo(claimed, userId));
            return {
              results: claimed.map((r) =>
                r.sync === 'local' && mine.has(r) ? { ...r, sync: 'pending' } : r,
              ),
            };
          }),
        endAccount: (userId) => set((s) => ({ results: keptAfterAccountEnds(s.results, userId) })),
        deleteFromOtherAccounts: (userId) =>
          set((s) => {
            const others = new Set(fromOtherAccounts(s.results, userId));
            return { results: s.results.filter((r) => !others.has(r)) };
          }),
        applyVerdicts: (verdicts) => {
          const byId = new Map(verdicts.map((v) => [v.clientResultId, v]));
          set((s) => {
            const results: SessionResult[] = [];
            const notes: RejectedNote[] = [];
            for (const r of s.results) {
              const v = byId.get(r.clientResultId);
              if (v?.status === 'rejected') {
                notes.push({ lessonId: r.lessonId, localDate: r.localDate, flags: v.flags });
              } else {
                if (!v) {
                  results.push(r);
                } else {
                  // D101: judged at last: no longer held.
                  const { held: _held, ...judged } = r;
                  results.push({ ...judged, sync: v.status, flags: v.flags });
                }
              }
            }
            if (notes.length === 0) return { results };
            return { results, rejected: [...s.rejected, ...notes].slice(-MAX_REJECTED_NOTES) };
          });
        },
        pendingResults: () =>
          get()
            .results.filter((r) => r.sync === 'pending')
            .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt)),
        holdResults: (ids, now, appVersion) =>
          set((s) => {
            const held = new Set(ids);
            return {
              results: s.results.map((r) =>
                held.has(r.clientResultId) && r.sync === 'pending'
                  ? markHeld(r, now, appVersion)
                  : r,
              ),
            };
          }),
        closeResults: (ids) =>
          set((s) => {
            const closing = new Set(ids);
            const results = s.results.filter(
              (r) => !(closing.has(r.clientResultId) && r.sync === 'pending' && r.held),
            );
            return results.length === s.results.length ? s : { results };
          }),
        addResult: (result) =>
          set((s) =>
            s.results.some((r) => r.clientResultId === result.clientResultId)
              ? s
              : { results: [...s.results, result] },
          ),
        prune: (now) =>
          set((s) => {
            const results = s.results.filter((r) => keepResult(r, now));
            return results.length === s.results.length ? s : { results };
          }),
        resetAll: () => set({ results: [], rejected: [] }),
      }),
      {
        name: 'progress',
        onRehydrateStorage: reportHydration('progress'),
        version: PROGRESS_VERSION,
        storage: jsonStorage<ProgressData>(storage),
        partialize: (s) => ({ results: s.results, rejected: s.rejected }),
        migrate: (saved, version) => migrateProgress(saved, version) as ProgressData,
        merge: mergeProgress,
      },
    ),
  );
  return Object.assign(store, { disk });
}

export const useProgress = createProgressStore(deviceKeyValue);
