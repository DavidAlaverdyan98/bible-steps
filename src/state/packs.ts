import { create } from 'zustand';

import { setDownloadedLessons, setPaidLessons } from '@/content/loader';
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
  /** D108: makes these paid Heroes lessons visible (empty while locked). */
  applyPaid: (lessons: readonly Lesson[]) => void;
};

export const usePacks = create<Packs>()((set) => ({
  revision: 0,
  known: [],
  apply: (lessons, known) => {
    setDownloadedLessons(lessons);
    set((s) => ({ revision: s.revision + 1, known }));
  },
  applyPaid: (lessons) => {
    setPaidLessons(lessons);
    set((s) => ({ revision: s.revision + 1 }));
  },
}));
