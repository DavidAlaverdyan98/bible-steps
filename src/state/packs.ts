import { useMemo } from 'react';
import { create } from 'zustand';

import { setDownloadedLessons } from '@/content/loader';
import type { ManifestEntry } from '@/content/packFormat';
import type { Lesson } from '@/content/schema';

/* The downloaded packs as screens see them (R22): a revision that changes whenever the installed
   lessons change, so lesson lists recompute, and the last manifest, so a level that isn't on the
   phone yet can say so. Not saved: src/content/packs.ts keeps the packs. */

type Packs = {
  revision: number;
  known: ManifestEntry[];
  /** Makes these lessons the downloaded ones and remembers the manifest. */
  apply: (lessons: readonly Lesson[], known: ManifestEntry[]) => void;
};

export const usePacks = create<Packs>()((set) => ({
  revision: 0,
  known: [],
  apply: (lessons, known) => {
    setDownloadedLessons(lessons);
    set((s) => ({ revision: s.revision + 1, known }));
  },
}));

/** R22: the levels of a course the manifest lists but the phone has no lessons of yet. */
export function useWaitingLevels(
  courseId: string | null,
  shownLevels: readonly number[],
): number[] {
  const known = usePacks((s) => s.known);
  return useMemo(() => {
    const shown = new Set(shownLevels);
    const levels = known
      .filter((k) => k.course === courseId && !shown.has(k.level))
      .map((k) => k.level);
    return [...new Set(levels)].sort((a, b) => a - b);
  }, [known, courseId, shownLevels]);
}
