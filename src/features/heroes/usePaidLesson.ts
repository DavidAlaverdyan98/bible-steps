import { useEffect } from 'react';

import { outlineLesson } from '@/content/heroesOutline';
import { useHeroesUnlocked } from '@/state/heroes';
import { useContentLanguage } from '@/state/selectors';

import { appHeroesPacks } from './appHeroes';

/**
 * D108, H7: what a lesson screen does with a paid Bible Heroes lesson whose body isn't on this
 * phone: `plans` (locked: show the plans) or `downloading` (open: its pack is on its way). `none`
 * for every other lesson. Every entry goes through here: rows, deep links, repeats and the
 * development "Show all levels" switch (paid bodies are never on the phone while locked).
 */
export function usePaidLessonGate(
  lessonId: string,
  onPhone: boolean,
): 'none' | 'plans' | 'downloading' {
  const outline = onPhone ? null : outlineLesson(lessonId);
  const unlocked = useHeroesUnlocked();
  const lang = useContentLanguage();
  const level = outline?.level;
  useEffect(() => {
    if (level !== undefined && unlocked) void appHeroesPacks().ensure(level, lang);
  }, [level, unlocked, lang]);
  if (!outline) return 'none';
  return unlocked ? 'downloading' : 'plans';
}

/** D108, H7: a hero's page downloads its paid pack (if open) when it is shown. */
export function useHeroPack(level: number | null): void {
  const unlocked = useHeroesUnlocked();
  const lang = useContentLanguage();
  useEffect(() => {
    if (level !== null && unlocked) void appHeroesPacks().ensure(level, lang);
  }, [level, unlocked, lang]);
}
