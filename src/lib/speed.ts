import { useSyncExternalStore } from 'react';

/* D70: the speed readout for Task 3.9 (architecture "Performance budgets"). It only measures: it
   never changes what the app does, sends nothing, and store builds don't show it. */

export const START_BUDGET_MS = 3000;
export const NEXT_EXERCISE_BUDGET_MS = 100;

/** React Native's startup marks, on the same clock as `performance.now()` when the phone has them. */
export type StartupMarks = {
  startTime?: number | null;
  executeJavaScriptBundleEntryPointStart?: number | null;
};

export type SpeedReport = {
  /** App launch (native start) → Home on screen, when the phone reports its start time. */
  startMs: number | null;
  /** The app's code starting to run → Home on screen. */
  codeToHomeMs: number | null;
  /** Continue → next exercise on screen: the last one and the slowest, and how many. */
  next: { lastMs: number; slowestMs: number; count: number } | null;
};

const EMPTY: SpeedReport = { startMs: null, codeToHomeMs: null, next: null };
const round = (ms: number) => Math.round(ms);
/** A start mark from another clock would give nonsense; anything outside a minute is ignored. */
const plausible = (ms: number) => ms >= 0 && ms < 60_000;

export function createSpeedMeter(now: () => number, startup: () => StartupMarks | null) {
  const codeStart = now();
  let report: SpeedReport = EMPTY;
  let pressedAt: number | null = null;
  const listeners = new Set<() => void>();
  const set = (next: SpeedReport) => {
    report = next;
    for (const l of listeners) l();
  };

  return {
    /** Home is on screen. Only the first time counts. */
    homeShown(): void {
      if (report.codeToHomeMs !== null) return;
      const at = now();
      const marks = startup();
      const since = (mark: number | null | undefined) =>
        typeof mark === 'number' && mark > 0 && plausible(at - mark) ? round(at - mark) : null;
      set({
        ...report,
        startMs: since(marks?.startTime),
        codeToHomeMs: since(marks?.executeJavaScriptBundleEntryPointStart) ?? round(at - codeStart),
      });
    },
    /** Continue was tapped in a lesson. */
    continuePressed(): void {
      pressedAt = now();
    },
    /** An exercise is on screen; it counts only right after a Continue. */
    exerciseShown(): void {
      if (pressedAt === null) return;
      const ms = round(now() - pressedAt);
      pressedAt = null;
      const before = report.next;
      set({
        ...report,
        next: {
          lastMs: ms,
          slowestMs: Math.max(ms, before?.slowestMs ?? 0),
          count: (before?.count ?? 0) + 1,
        },
      });
    },
    /** A lesson ended or was left: a pending Continue no longer leads to an exercise. */
    cancel(): void {
      pressedAt = null;
    },
    report: (): SpeedReport => report,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

type PerformanceWithStartup = { rnStartupTiming?: StartupMarks };

function startupMarks(): StartupMarks | null {
  try {
    return (performance as unknown as PerformanceWithStartup).rnStartupTiming ?? null;
  } catch {
    return null;
  }
}

/** The app's one meter. */
export const speed = createSpeedMeter(() => performance.now(), startupMarks);

/** Runs `fn` once the frame now being prepared is on screen. */
export function afterPaint(fn: () => void): () => void {
  const id = requestAnimationFrame(() => fn());
  return () => cancelAnimationFrame(id);
}

export function useSpeedReport(): SpeedReport {
  return useSyncExternalStore(speed.subscribe, speed.report);
}
