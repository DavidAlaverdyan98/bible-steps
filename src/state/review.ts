import { useMemo } from 'react';

import { PERSON_LESSON_IDS } from '@/content/peopleData';
import { dueItems, practiceItems, previewReview, type ReviewItem } from '@/domain/review.ts';
import { useToday } from '@/lib/clock';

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

/** R19, R20, D96: the items due today in active courses and from person lessons, weakest first. */
export function useDueItems(): ReviewItem[] {
  const queue = useReviewQueue();
  const today = useToday();
  const courses = useSettings((s) => s.activeCourses);
  return useMemo(() => {
    const active = new Set(courses.filter((c) => c.active).map((c) => c.courseId));
    return practiceItems(dueItems(queue, today), active, PERSON_LESSON_IDS);
  }, [queue, today, courses]);
}
