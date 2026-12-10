import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

/* The flame is the streak (D36). Screens keep using <Hero mood size say />: the streak reaches the
   hero through this context, set once at the root of the app. */

export type HeroStreak = {
  streak: number;
  /** A grace day covered a missed day and no goal was met since: the flame is a little dimmer. */
  dimmed: boolean;
};

/** Without a provider (the component gallery, tests): a 3-day flame. */
const DEFAULT: HeroStreak = { streak: 3, dimmed: false };
const Context = createContext<HeroStreak>(DEFAULT);

export function HeroStreakProvider({
  value,
  children,
}: {
  value: HeroStreak;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** The streak the hero last showed on a screen in view; null before the first one. */
let lastShown: number | null = null;

/** Tests start from a clean slate. */
export function resetHeroFlameMemory(): void {
  lastShown = null;
}

export type FlameStreak = HeroStreak & {
  /** The streak to grow from (the size the hero last showed), or null: no change to show. */
  from: number | null;
};

/**
 * The streak to draw, and where it grows from. When the streak went up since a hero on a visible
 * screen last showed it, the next visible hero grows the flame from the old size (the Complete
 * screen after a lesson). Heroes on screens out of view don't count, so they don't use it up.
 */
export function useFlameStreak(active: boolean): FlameStreak {
  const { streak, dimmed } = useContext(Context);
  const [from, setFrom] = useState<number | null>(() =>
    active && lastShown !== null && lastShown !== streak ? lastShown : null,
  );
  const shownRef = useRef<number>(from ?? streak);

  useEffect(() => {
    if (!active) return;
    if (shownRef.current !== streak) {
      // Only if no other hero in view has shown the new streak yet (back on Home after Complete).
      if (lastShown !== streak) setFrom(shownRef.current);
      shownRef.current = streak;
    }
    lastShown = streak;
  }, [active, streak]);

  return { streak, dimmed, from: from !== null && from !== streak ? from : null };
}
