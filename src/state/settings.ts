import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { DEFAULT_GOAL, DEFAULT_REMINDER_TIME, type GoalMinutes } from '@/domain/config.ts';
import { enroll, mergeServerCourses, type ServerCourse, unenroll } from '@/domain/enrollment.ts';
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
  /** Adds a course, or makes it active again (R5). `addedAt` is an ISO instant. */
  addCourse: (courseId: string, addedAt: string) => void;
  /** Removes a course from my courses; its progress is kept (R5). */
  removeCourse: (courseId: string) => void;
  /** The server's course list, except the courses whose change isn't sent yet (R29). */
  applyServerCourses: (courses: readonly ServerCourse[], pending: readonly string[]) => void;
  completeOnboarding: () => void;
  /** R21: turns reminders on or off; either way S17 counts as asked. */
  setRemindersEnabled: (enabled: boolean) => void;
  /** R21: the reminder time, HH:MM. */
  setReminderTime: (time: string) => void;
  /** D66: S17 was answered with "Not now". */
  markRemindersAsked: () => void;
  /** D37, D73: turns sound effects on or off (stays on this phone, R26). */
  setSoundEffects: (enabled: boolean) => void;
  /** D104: S11 was offered, or its reminder closed, at `at` (ISO): asked again 7 days later. */
  markSignUpAsked: (at: string) => void;
  /** D106: the course Home shows, kept after a restart (null: Home suggests one, R9). */
  setHomeCourse: (courseId: string | null) => void;
  /** D59: back to a new install (sign-out). */
  resetAll: () => void;
};

export type Settings = SettingsData & SettingsActions;

export const DEFAULT_SETTINGS: SettingsData = {
  uiLanguage: null,
  dailyGoal: DEFAULT_GOAL,
  goalHistory: [],
  onboardingDone: false,
  activeCourses: [],
  reminders: { enabled: false, time: DEFAULT_REMINDER_TIME, asked: false },
  soundEffects: true,
  signUpAskedAt: null,
  homeCourseId: null,
};

export const SETTINGS_VERSION = 3;

/** The date given to a goal that was saved before goal history existed (D40 makes any date work). */
const FIRST_DAY = '2000-01-01';

/**
 * Brings saved settings up to the current version. Version 0 is anything saved before versions
 * were set: fields added since then get their defaults, and the old goal becomes the history.
 */
export function migrateSettings(saved: unknown, version: number): unknown {
  if (version >= SETTINGS_VERSION || typeof saved !== 'object' || saved === null) return saved;
  let old = saved as Partial<Record<keyof SettingsData, unknown>>;
  if (version < 1) {
    const goal = old.dailyGoal ?? DEFAULT_GOAL;
    old = {
      ...DEFAULT_SETTINGS,
      ...old,
      goalHistory: old.goalHistory ?? [{ from: FIRST_DAY, minutes: goal }],
      activeCourses: Array.isArray(old.activeCourses)
        ? old.activeCourses.map((c: unknown) => ({ active: true, ...(c as object) }))
        : [],
    };
  }
  // Version 2 (Step 3): reminders, off until the user says yes (R21, D66).
  if (version < 2) {
    old = { ...old, reminders: old.reminders ?? DEFAULT_SETTINGS.reminders };
  }
  // Version 3 (Step 3): sound effects, on by default (D37, D73).
  return { ...old, soundEffects: old.soundEffects ?? DEFAULT_SETTINGS.soundEffects };
}

/** D43: each saved field is checked on its own; a damaged one goes back to its default. */
export function mergeSettings(saved: unknown, current: Settings): Settings {
  if (saved === undefined) return current;
  if (typeof saved !== 'object' || saved === null) {
    log.warn('Saved settings could not be read; using defaults (D43)');
    return current;
  }
  const raw = saved as Record<string, unknown>;
  const damaged: string[] = [];
  const field = <K extends keyof SettingsData>(key: K): SettingsData[K] => {
    const parsed = SettingsDataSchema.shape[key].safeParse(raw[key]);
    if (parsed.success) return parsed.data as SettingsData[K];
    damaged.push(key);
    return current[key];
  };
  const data: SettingsData = {
    uiLanguage: field('uiLanguage'),
    dailyGoal: field('dailyGoal'),
    goalHistory: field('goalHistory'),
    onboardingDone: field('onboardingDone'),
    activeCourses: field('activeCourses'),
    reminders: field('reminders'),
    soundEffects: field('soundEffects'),
    signUpAskedAt: field('signUpAskedAt'),
    homeCourseId: field('homeCourseId'),
  };
  // Field names only, never their values.
  if (damaged.length > 0) log.warn(`Saved settings: reset ${damaged.join(', ')} (D43)`);
  return { ...current, ...data };
}

function dataOf(s: Settings): SettingsData {
  const {
    uiLanguage,
    dailyGoal,
    goalHistory,
    onboardingDone,
    activeCourses,
    reminders,
    soundEffects,
    signUpAskedAt,
    homeCourseId,
  } = s;
  return {
    uiLanguage,
    dailyGoal,
    goalHistory,
    onboardingDone,
    activeCourses,
    reminders,
    soundEffects,
    signUpAskedAt,
    homeCourseId,
  };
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
          set((s) => ({ activeCourses: enroll(s.activeCourses, courseId, addedAt) })),
        removeCourse: (courseId) =>
          set((s) => ({ activeCourses: unenroll(s.activeCourses, courseId) })),
        applyServerCourses: (courses, pending) =>
          set((s) => ({ activeCourses: mergeServerCourses(s.activeCourses, courses, pending) })),
        completeOnboarding: () => set({ onboardingDone: true }),
        setRemindersEnabled: (enabled) =>
          set((s) => ({ reminders: { ...s.reminders, enabled, asked: true } })),
        setReminderTime: (time) => set((s) => ({ reminders: { ...s.reminders, time } })),
        markRemindersAsked: () => set((s) => ({ reminders: { ...s.reminders, asked: true } })),
        setSoundEffects: (soundEffects) => set({ soundEffects }),
        markSignUpAsked: (signUpAskedAt) => set({ signUpAskedAt }),
        setHomeCourse: (homeCourseId) => set({ homeCourseId }),
        resetAll: () => set({ ...DEFAULT_SETTINGS }),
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
