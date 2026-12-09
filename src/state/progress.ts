import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { SessionResult } from '@/domain/types.ts';
import type { KeyValue } from '@/data/keyValue';
import { deviceKeyValue, jsonStorage } from '@/data/storage';
import { log } from '@/lib/log';

import { reportHydration } from './hydrationErrors';

import { SessionResultSchema } from './schemas';

/* Finished lessons (D31). Results are only ever added; Home computes everything from them. */

export type ProgressData = { results: SessionResult[] };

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
  /** D18: results saved without an account (`local`) are sent under the new one. */
  markLocalPending: () => void;
  /** R29: saves each server verdict on its result (unknown IDs are ignored). */
  applyVerdicts: (verdicts: Verdict[]) => void;
  /** Results waiting to be sent, oldest first. */
  pendingResults: () => SessionResult[];
};

export const PROGRESS_VERSION = 1;

/**
 * Version 0 is anything saved before versions were set: results get the fields added since then
 * (`sync` is 'local' in Step 1). Nothing is dropped here; `mergeProgress` checks each result.
 */
export function migrateProgress(saved: unknown, version: number): unknown {
  if (version >= PROGRESS_VERSION || typeof saved !== 'object' || saved === null) return saved;
  const results: unknown = (saved as { results?: unknown }).results;
  return {
    results: Array.isArray(results)
      ? results.map((r: unknown) => ({ sync: 'local', ...(r as object) }))
      : [],
  };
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
  return { ...current, results };
}

/**
 * Call its actions only after it has loaded (the splash screen waits for that): a write before
 * would replace the saved data.
 *
 * A progress store saved in `kv`. The app uses one; tests make fresh ones to simulate a restart. */
export function createProgressStore(kv: KeyValue) {
  return create<Progress>()(
    persist(
      (set, get) => ({
        results: [],
        markLocalPending: () =>
          set((s) => ({
            results: s.results.map((r) => (r.sync === 'local' ? { ...r, sync: 'pending' } : r)),
          })),
        applyVerdicts: (verdicts) => {
          const byId = new Map(verdicts.map((v) => [v.clientResultId, v]));
          set((s) => ({
            results: s.results.map((r) => {
              const v = byId.get(r.clientResultId);
              return v ? { ...r, sync: v.status, flags: v.flags } : r;
            }),
          }));
        },
        pendingResults: () =>
          get()
            .results.filter((r) => r.sync === 'pending')
            .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt)),
        addResult: (result) =>
          set((s) =>
            s.results.some((r) => r.clientResultId === result.clientResultId)
              ? s
              : { results: [...s.results, result] },
          ),
        resetAll: () => set({ results: [] }),
      }),
      {
        name: 'progress',
        onRehydrateStorage: reportHydration('progress'),
        version: PROGRESS_VERSION,
        storage: jsonStorage<ProgressData>(kv),
        partialize: (s) => ({ results: s.results }),
        migrate: (saved, version) => migrateProgress(saved, version) as ProgressData,
        merge: mergeProgress,
      },
    ),
  );
}

export const useProgress = createProgressStore(deviceKeyValue);
