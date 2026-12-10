// GENERATED – do not edit. Copied from src/domain/config.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

/* Every tunable number of the business rules, in one place (R33). */

/** Daily goal choices in minutes (R7, S03). */
export const GOAL_OPTIONS = [5, 10, 15, 20] as const;
export type GoalMinutes = (typeof GOAL_OPTIONS)[number];
export const DEFAULT_GOAL: GoalMinutes = 10;

/** D26: a wrong exercise comes back at the end of the lesson at most this many times. */
export const MAX_REPEATS = 2;

/** D38: the "Three in a row!" banner. */
export const RIGHT_IN_A_ROW_BANNER = 3;

/* Grace days and protected dates (R11–R13, D3, D5, D6). */

/** R12, D6: the most grace days a user can hold. */
export const MAX_GRACE_DAYS = 2;
/** R12, D6: one grace day is earned each time the streak reaches a multiple of this. */
export const GRACE_EARN_EVERY = 7;
/** D3, D50: at most one protected date per this many days. */
export const PROTECTED_DATE_EVERY_DAYS = 7;
/** R32, D3: the saved time zone changes at most once in this many hours. */
export const TIME_ZONE_CHANGE_MIN_HOURS = 24;

/* The server's checks on a result (R30, R31, D8, D10, D12). Starting values, to tune with beta
   data (R33). */

/** R30, D10: a lesson takes at least this many seconds per distinct exercise. */
export const LESSON_SECONDS_PER_EXERCISE = 15;
/** D10: a Practice session takes at least this many seconds per item. */
export const PRACTICE_SECONDS_PER_ITEM = 5;
/** R30, D10: at most this many accepted lessons in the hour before a result. */
export const MAX_LESSONS_PER_HOUR = 10;
/** D10: at most this many accepted Practice sessions in the hour before a result. */
export const MAX_PRACTICE_PER_HOUR = 10;
/** D10: a finish time more than this many minutes ahead of the server's clock is rejected. */
export const FUTURE_CLOCK_TOLERANCE_MINUTES = 5;
/** R31, D12: results older than this many hours add progress but no minutes. */
export const LATE_WINDOW_HOURS = 48;
/** D8: Practice items answered per minute counted. */
export const PRACTICE_ITEMS_PER_MINUTE = 3;
/** D8: the largest Practice session the app makes; a bigger one is flagged `too_long`. */
export const PRACTICE_MAX_ITEMS = 30;

/** D22: the minimum age to make an account, until the legal check (O7) sets the real one. */
export const MIN_ACCOUNT_AGE = 16;
/** D57: the version of the terms people accept at sign-up; a new one asks again. */
export const TERMS_VERSION = '2026-12-09';
/** D60: synced results kept on the phone, in days; the server keeps them all. */
export const KEEP_SYNCED_DAYS = 60;

/* Review and Practice (R16–R20, D8, D15). */

/** R18: days until an item at level 1, 2, 3, 4 or 5 comes due again. */
export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const;
/** R17: the highest strength level. */
export const REVIEW_MAX_LEVEL = 5;
/** D8: the smallest Practice session (also the size once the goal is met). */
export const PRACTICE_MIN_ITEMS = 6;

/* Reminders (R21, D66). */

/** R21: the default reminder time, local wall clock. */
export const DEFAULT_REMINDER_TIME = '19:00';
/** D66: reminders are scheduled this many days ahead, and again each time the app opens. */
export const REMINDER_DAYS_AHEAD = 7;
/** D66: the time chooser offers times in steps of this many minutes… */
export const REMINDER_STEP_MINUTES = 30;
/** D66: …from this time… */
export const REMINDER_EARLIEST = '06:00';
/** D66: …to this time. */
export const REMINDER_LATEST = '22:30';
