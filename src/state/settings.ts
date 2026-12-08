import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { DEFAULT_GOAL, type GoalMinutes } from '@/domain/config.ts';
import type { LocalDate } from '@/domain/time.ts';
import type { Lang } from '@/domain/types.ts';
import type { KeyValue } from '@/data/keyValue';
import { deviceKeyValue, jsonStorage } from '@/data/storage';
import { log } from '@/lib/log';

import { reportHydration } from './hydrationErrors';

import { SettingsDataSchema, type SettingsData } from './schemas';

export type { SettingsData };

export type SettingsActions = {
  /** R1: the app language. Until the user picks one, the phone's language decides. */
  setUiLanguage: (language: Lang) => void;
  /** R1, D1: the goal applies from `today`; a second change on the same day replaces the first. */
  setDailyGoal: (minutes: GoalMinutes, today: LocalDate) => void;
  /** Adds a course, or makes it active again. `addedAt` is an ISO instant. */
  addCourse: (courseId: string, addedAt: string) => void;
  completeOnboarding: () => void;
};

export type Settings = SettingsData & SettingsActions;

export const DEFAULT_SETTINGS: SettingsData = {
  uiLanguage: null,
  dailyGoal: DEFAULT_GOAL,
  goalHistory: [],
  onboardingDone: false,
  activeCourses: [],
};

export const SETTINGS_VERSION = 1;

/** The date given to a goal that was saved before goal history existed (D40 makes any date work). */
const FIRST_DAY = '2000-01-01';

/**
 * Brings saved settings up to the current version. Version 0 is anything saved before versions
 * were set: fields added since then get their defaults, and the old goal becomes the history.
 */
export function migrateSettings(saved: unknown, version: number): unknown {
  if (version >= SETTINGS_VERSION || typeof saved !== 'object' || saved === null) return saved;
  const old = saved as Partial<Record<keyof SettingsData, unknown>>;
  const goal = old.dailyGoal ?? DEFAULT_GOAL;
  return {
    ...DEFAULT_SETTINGS,
    ...old,
    goalHistory: old.goalHistory ?? [{ from: FIRST_DAY, minutes: goal }],
    activeCourses: Array.isArray(old.activeCourses)
      ? old.activeCourses.map((c: unknown) => ({ active: true, ...(c as object) }))
      : [],
  };
}

/** D43: settings that fail the check are replaced by the defaults. */
export function mergeSettings(saved: unknown, current: Settings): Settings {
  if (saved === undefined) return current;
  const parsed = SettingsDataSchema.safeParse(saved);
  if (!parsed.success) {
    log.warn('Saved settings failed the check; using defaults (D43)');
    return current;
  }
  return { ...current, ...parsed.data };
}

function dataOf(s: Settings): SettingsData {
  const { uiLanguage, dailyGoal, goalHistory, onboardingDone, activeCourses } = s;
  return { uiLanguage, dailyGoal, goalHistory, onboardingDone, activeCourses };
}

/**
 * Call its actions only after it has loaded (the splash screen waits for that): a write before
 * would replace the saved data.
 *
 * A settings store saved in `kv`. The app uses one; tests make fresh ones to simulate a restart. */
export function createSettingsStore(kv: KeyValue) {
  return create<Settings>()(
    persist(
      (set) => ({
        ...DEFAULT_SETTINGS,
        setUiLanguage: (uiLanguage) => set({ uiLanguage }),
        setDailyGoal: (minutes, today) =>
          set((s) => ({
            dailyGoal: minutes,
            goalHistory: [
              ...s.goalHistory.filter((g) => g.from !== today),
              { from: today, minutes },
            ],
          })),
        addCourse: (courseId, addedAt) =>
          set((s) =>
            s.activeCourses.some((c) => c.courseId === courseId)
              ? {
                  activeCourses: s.activeCourses.map((c) =>
                    c.courseId === courseId ? { ...c, active: true } : c,
                  ),
                }
              : { activeCourses: [...s.activeCourses, { courseId, addedAt, active: true }] },
          ),
        completeOnboarding: () => set({ onboardingDone: true }),
      }),
      {
        name: 'settings',
        onRehydrateStorage: reportHydration('settings'),
        version: SETTINGS_VERSION,
        storage: jsonStorage<SettingsData>(kv),
        partialize: dataOf,
        migrate: (saved, version) => migrateSettings(saved, version) as SettingsData,
        merge: mergeSettings,
      },
    ),
  );
}

export const useSettings = createSettingsStore(deviceKeyValue);
