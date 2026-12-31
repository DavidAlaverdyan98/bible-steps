import { z } from 'zod';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type { KeyValue } from '@/data/keyValue';
import { isOldExerciseId, retireLessonIds } from '@/domain/retiredLessons.ts';
import { mergeReview, type ReviewDelta, type ReviewQueue } from '@/domain/review.ts';
import { deviceKeyValue, jsonStorage } from '@/data/storage';
import { log } from '@/lib/log';

import { reportHydration } from './hydrationErrors';
import { ReviewQueueSchema, ServerStateSchema, type ServerState } from './schemas';

/* The last official snapshot from the sync function (R29, docs/architecture.md, "Data on the
   phone"). Home shows it plus the results not sent yet (D60). */

/** What the sync engine is doing now; not saved. 'waiting': it failed and will try again. */
export type SyncStatus = 'idle' | 'syncing' | 'waiting';

/**
 * D100: why the last sync didn't finish. `offline`: the phone has no network; `unreachable`: it has
 * one, but the server didn't answer; `server`: a passing server error; `refused`: the server
 * refused the call; `signed_out`: the session is gone. Not saved.
 */
export type SyncProblem = 'offline' | 'unreachable' | 'server' | 'refused' | 'signed_out';

export type ServerData = {
  snapshot: ServerState | null;
  lastSyncAt: string | null;
  /** The official review queue and its cursor (D64); null until the first sync that sends it. */
  review: ReviewQueue | null;
};

export type Server = ServerData & {
  status: SyncStatus;
  /** D100: null after a sync that worked, and before the first one. */
  problem: SyncProblem | null;
  /** Saves the official state of a successful sync and when it arrived. */
  saveSnapshot: (snapshot: ServerState, at: string) => void;
  /** Applies the review part of a sync reply (D64). */
  saveReview: (delta: ReviewDelta) => void;
  /** Leave `problem` out to keep the last one (a new sync starting). */
  setStatus: (status: SyncStatus, problem?: SyncProblem | null) => void;
  /** Sign-out: the next account starts without this one's numbers. */
  resetAll: () => void;
};

export const SERVER_VERSION = 2;
const EMPTY: ServerData = { snapshot: null, lastSyncAt: null, review: null };

const ServerDataSchema = z.object({
  snapshot: ServerStateSchema.nullable(),
  lastSyncAt: z.iso.datetime().nullable(),
  /** Missing in data saved before Step 3. */
  review: ReviewQueueSchema.nullable().default(null),
});

/**
 * Version 1 was saved before the 50 old lessons were replaced (D94): their completions move to the
 * retired ID and their Practice items go, once. Data that fails the check is left to `mergeServer`.
 */
export function migrateServer(saved: unknown, version: number): unknown {
  if (version >= SERVER_VERSION) return saved;
  const parsed = ServerDataSchema.safeParse(saved);
  if (!parsed.success) return saved;
  const { snapshot, review } = parsed.data;
  return {
    ...parsed.data,
    snapshot: snapshot && {
      ...snapshot,
      courses: snapshot.courses.map((c) => ({
        ...c,
        completedLessonIds: retireLessonIds(c.completedLessonIds),
      })),
    },
    review: review && {
      ...review,
      items: review.items.filter((i) => !isOldExerciseId(i.exerciseId)),
    },
  };
}

/** D43: a saved snapshot that fails the check is dropped; the next sync brings a new one. */
export function mergeServer(saved: unknown, current: Server): Server {
  if (saved === undefined) return current;
  const parsed = ServerDataSchema.safeParse(saved);
  if (!parsed.success) {
    log.warn('Saved server snapshot failed the check; waiting for the next sync (D43)');
    return current;
  }
  return { ...current, ...parsed.data };
}

export function createServerStore(kv: KeyValue) {
  // A status change also writes the partial state. A slow write must never land
  // after a newer reply (or after sign-out). jsonStorage handles disk errors.
  const storage = jsonStorage<ServerData>(kv);
  let saved = Promise.resolve();
  return create<Server>()(
    persist(
      (set, get) => ({
        ...EMPTY,
        status: 'idle',
        problem: null,
        saveSnapshot: (snapshot, at) => set({ snapshot, lastSyncAt: at }),
        saveReview: (delta) => set({ review: mergeReview(get().review, delta) }),
        setStatus: (status, problem) =>
          set(problem === undefined ? { status } : { status, problem }),
        resetAll: () => set({ ...EMPTY, status: 'idle', problem: null }),
      }),
      {
        name: 'server',
        onRehydrateStorage: reportHydration('server'),
        version: SERVER_VERSION,
        storage: {
          ...storage,
          setItem(key, data) {
            saved = saved.then(async () => {
              await storage.setItem(key, data);
            });
            return saved;
          },
        },
        partialize: ({ snapshot, lastSyncAt, review }) => ({ snapshot, lastSyncAt, review }),
        migrate: (saved, version) => migrateServer(saved, version) as ServerData,
        merge: mergeServer,
      },
    ),
  );
}

export const useServer = createServerStore(deviceKeyValue);
