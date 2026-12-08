/* Every tunable number of the business rules, in one place (R33). */

/** Daily goal choices in minutes (R7, S03). */
export const GOAL_OPTIONS = [5, 10, 15, 20] as const;
export type GoalMinutes = (typeof GOAL_OPTIONS)[number];
export const DEFAULT_GOAL: GoalMinutes = 10;

/** D26: a wrong exercise comes back at the end of the lesson at most this many times. */
export const MAX_REPEATS = 2;

/** D38: the "Three in a row!" banner. */
export const RIGHT_IN_A_ROW_BANNER = 3;
