import { useMemo } from 'react';

import { dueItems, practiceItems, previewReview, type ReviewItem } from '@/domain/review.ts';
import { useToday } from '@/lib/clock';

import { useHeroesUnlocked } from './heroes';
import { useMyResults } from './selectors';
import { useServer } from './server';
import { useSettings } from './settings';

/* The review queue on the phone (R16–R20, D60, D64): the server's official queue plus the results
   it hasn't judged yet. Without an account, the queue comes from this phone's results alone. */

export function useReviewQueue(): ReviewItem[] {
  const official = useServer((s) => s.review);
  const results = useMyResults();
  return useMemo(() => previewReview(official?.items ?? [], results), [official, results]);
}

/** R19, R20, D98: the items due today in active courses and People of the Bible, weakest first.
    D108: paid Heroes exercises only while Bible Heroes is open on this phone. */
export function useDueItems(): ReviewItem[] {
  const queue = useReviewQueue();
  const today = useToday();
  const courses = useSettings((s) => s.activeCourses);
  const heroesOpen = useHeroesUnlocked();
  return useMemo(() => {
    const active = new Set(courses.filter((c) => c.active).map((c) => c.courseId));
    return practiceItems(dueItems(queue, today), active, heroesOpen);
  }, [queue, today, courses, heroesOpen]);
}
