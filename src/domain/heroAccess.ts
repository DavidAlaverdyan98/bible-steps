import { PEOPLE_COURSE_ID } from './config.ts';

/** D108: position is relative to one hero. No other course requires this purchase. */
export function needsHeroesSubscription(lesson: { course: string; position: number }): boolean {
  return lesson.course === PEOPLE_COURSE_ID && lesson.position !== 1;
}
