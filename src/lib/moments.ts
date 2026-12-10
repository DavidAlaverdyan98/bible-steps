import * as Haptics from 'expo-haptics';

import type { HeroMood } from '@/ui/hero/moods';

/* Every game reaction starts here (D37): haptics now, sounds in Step 3. Screens call a moment and
   get back the hero's mood and line; they never call expo-haptics (or later expo-audio) themselves.
   Reduce motion is handled where things move (Hero, Confetti, the option shake). */

/** The line variants per moment: translation keys under `hero.*`, one picked at random. */
export const HERO_LINES = {
  correct: ['hero.correct.1', 'hero.correct.2', 'hero.correct.3', 'hero.correct.4'],
  wrong: ['hero.wrong.1', 'hero.wrong.2'],
  lessonComplete: ['hero.lessonComplete.1', 'hero.lessonComplete.2'],
  goalMet: ['hero.goalMet.1'],
  streakExtended: ['hero.streakExtended.1'],
  levelComplete: ['hero.levelComplete.1'],
  courseComplete: ['hero.courseComplete.1'],
} as const;

type LineKey = (typeof HERO_LINES)[keyof typeof HERO_LINES][number];
export type HeroLine = { key: LineKey; values?: { count: number } };

export type MomentResult = { mood: HeroMood; line: HeroLine | null; confetti: boolean };

export type HapticsPort = {
  selection: () => void;
  success: () => void;
  warning: () => void;
  light: () => void;
};

export type MomentsDeps = {
  haptics: HapticsPort;
  /** 0 ≤ n < 1; picks one of a few line variants. */
  random: () => number;
  /** Runs `fn` after `ms` (a short second tap for celebrations). */
  later: (fn: () => void, ms: number) => void;
};

const CELEBRATION_SECOND_TAP_MS = 150;

function pick<T>(random: () => number, items: readonly [T, ...T[]]): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))] ?? items[0];
}

export function createMoments({ haptics, random, later }: MomentsDeps) {
  const celebrate = () => {
    haptics.success();
    later(haptics.light, CELEBRATION_SECOND_TAP_MS);
  };
  return {
    /** An option was chosen. */
    select(): MomentResult {
      haptics.selection();
      return { mood: 'idle', line: null, confetti: false };
    },
    /** A right answer: a small hop (happy). Cheer is kept for completions (HERO-SPEC). */
    correct(): MomentResult {
      haptics.success();
      return { mood: 'happy', line: { key: pick(random, HERO_LINES.correct) }, confetti: false };
    },
    wrong(): MomentResult {
      haptics.warning();
      return { mood: 'oops', line: { key: pick(random, HERO_LINES.wrong) }, confetti: false };
    },
    /** A wrong pair in match pairs, cleared at once: a gentle tap, no line (graded at Check). */
    mismatch(): MomentResult {
      haptics.warning();
      return { mood: 'idle', line: null, confetti: false };
    },
    lessonComplete(minutes: number): MomentResult {
      celebrate();
      return {
        mood: 'cheer',
        line: { key: pick(random, HERO_LINES.lessonComplete), values: { count: minutes } },
        confetti: true,
      };
    },
    goalMet(): MomentResult {
      haptics.success();
      return { mood: 'cheer', line: { key: pick(random, HERO_LINES.goalMet) }, confetti: false };
    },
    streakExtended(): MomentResult {
      haptics.success();
      return {
        mood: 'cheer',
        line: { key: pick(random, HERO_LINES.streakExtended) },
        confetti: false,
      };
    },
    /** S16: a big moment, so the hero cheers; a single gentle tap, and no confetti (D67). */
    levelComplete(): MomentResult {
      haptics.success();
      return {
        mood: 'cheer',
        line: { key: pick(random, HERO_LINES.levelComplete) },
        confetti: false,
      };
    },
    /** S16: the whole course; the one big celebration. */
    courseComplete(): MomentResult {
      celebrate();
      return {
        mood: 'cheer',
        line: { key: pick(random, HERO_LINES.courseComplete) },
        confetti: true,
      };
    },
  };
}

export type Moments = ReturnType<typeof createMoments>;

/** Haptics fail quietly where the phone has none (web, some Androids). */
const quiet = (p: Promise<unknown>) => void p.catch(() => undefined);

export const expoHaptics: HapticsPort = {
  selection: () => quiet(Haptics.selectionAsync()),
  success: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  light: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
};

export const moments: Moments = createMoments({
  haptics: expoHaptics,
  random: Math.random,
  later: (fn, ms) => {
    setTimeout(fn, ms);
  },
});
