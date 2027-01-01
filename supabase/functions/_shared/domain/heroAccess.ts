// GENERATED – do not edit. Copied from src/domain/heroAccess.ts by `npm run sync:domain` (D23).
// Change the source file, then run `npm run sync:domain`.

import { PEOPLE_COURSE_ID } from './config.ts';

/** D108: position is relative to one hero. No other course requires this purchase. */
export function needsHeroesSubscription(lesson: { course: string; position: number }): boolean {
  return lesson.course === PEOPLE_COURSE_ID && lesson.position !== 1;
}
