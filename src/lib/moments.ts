import * as Haptics from 'expo-haptics';

import { useSettings } from '@/state/settings';
import type { HeroMood } from '@/ui/hero/moods';

import { expoSounds, type SoundName } from './sounds';

/* Every game reaction starts here (D37, D73): haptics, sounds, hero mood and confetti. Screens
   call a moment and get back the hero's mood and line; they never call expo-haptics or expo-audio
   themselves. Reduce motion is handled where things move (Hero, Confetti, shakes, flips). */

/** The line variants per moment: translation keys under `hero.*`, one picked at random. */
export const HERO_LINES = {
  correct: ['hero.correct.1', 'hero.correct.2', 'hero.correct.3', 'hero.correct.4'],
  wrong: ['hero.wrong.1', 'hero.wrong.2'],
  lessonComplete: ['hero.lessonComplete.1', 'hero.lessonComplete.2'],
  goalMet: ['hero.goalMet.1'],
  streakExtended: ['hero.streakExtended.1'],
  levelComplete: ['hero.levelComplete.1'],
  courseComplete: ['hero.courseComplete.1'],
  personComplete: ['hero.personComplete.1'],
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

export type SoundsPort = {
  play: (name: SoundName) => void;
};

export type MomentsDeps = {
  haptics: HapticsPort;
  sounds: SoundsPort;
  /** Reads the Me → Sound effects setting (D37). */
  soundEnabled: () => boolean;
  /** 0 ≤ n < 1; picks one of a few line variants. */
  random: () => number;
  /** Runs `fn` after `ms` (a short second tap for celebrations). */
  later: (fn: () => void, ms: number) => void;
};

const CELEBRATION_SECOND_TAP_MS = 150;

function pick<T>(random: () => number, items: readonly [T, ...T[]]): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))] ?? items[0];
}

export function createMoments({ haptics, sounds, soundEnabled, random, later }: MomentsDeps) {
  const play = (name: SoundName) => {
    if (soundEnabled()) sounds.play(name);
  };
  const celebrate = () => {
    haptics.success();
    later(haptics.light, CELEBRATION_SECOND_TAP_MS);
  };
  return {
    button: () => play('button'),
    sheetOpen: () => play('sheetOpen'),
    unlock: () => play('unlock'),
    friend: () => play('friend'),
    challengeDone: () => play('challengeDone'),
    reminder: () => play('reminder'),
    /** An option or tile was chosen. */
    select(cue: 'tap' | 'match' | 'place' = 'tap'): MomentResult {
      haptics.selection();
      play(cue);
      return { mood: 'idle', line: null, confetti: false };
    },
    /** A right answer: a small hop (happy). Cheer is kept for completions (HERO-SPEC). */
    correct(): MomentResult {
      haptics.success();
      play('correct');
      return { mood: 'happy', line: { key: pick(random, HERO_LINES.correct) }, confetti: false };
    },
    wrong(): MomentResult {
      haptics.warning();
      play('wrong');
      return { mood: 'oops', line: { key: pick(random, HERO_LINES.wrong) }, confetti: false };
    },
    /** A wrong pair in match pairs, cleared at once: a gentle tap, no line (graded at Check). */
    mismatch(): MomentResult {
      haptics.warning();
      play('mismatch');
      return { mood: 'idle', line: null, confetti: false };
    },
    lessonComplete(minutes: number, isPractice = false): MomentResult {
      celebrate();
      play('lessonComplete');
      const key = isPractice
        ? HERO_LINES.lessonComplete[0]
        : pick(random, HERO_LINES.lessonComplete);
      return {
        mood: 'cheer',
        line: { key, values: { count: minutes } },
        confetti: true,
      };
    },
    /** S09 when today's daily goal is just met: cheer, confetti and its own bell flourish (D91). */
    goalMet(): MomentResult {
      celebrate();
      play('goalMet');
      return { mood: 'cheer', line: { key: pick(random, HERO_LINES.goalMet) }, confetti: true };
    },
    /** S09 on the first finished lesson/Practice of the day: streak sound + flame growth (D71, D73). */
    streakExtended(): MomentResult {
      celebrate();
      play('streak');
      return {
        mood: 'cheer',
        line: { key: pick(random, HERO_LINES.streakExtended) },
        confetti: true,
      };
    },
    /** S16: a big moment, so the hero cheers and the milestone lights up; no confetti (D67). */
    levelComplete(): MomentResult {
      haptics.success();
      play('levelComplete');
      return {
        mood: 'cheer',
        line: { key: pick(random, HERO_LINES.levelComplete) },
        confetti: false,
      };
    },
    /** D98: a person's story finished: the level sound and a cheer, no confetti, nothing earned. */
    personComplete(): MomentResult {
      haptics.success();
      play('levelComplete');
      return {
        mood: 'cheer',
        line: { key: pick(random, HERO_LINES.personComplete) },
        confetti: false,
      };
    },
    /** S16: the whole course; the one big celebration. */
    courseComplete(): MomentResult {
      celebrate();
      play('courseComplete');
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
  sounds: expoSounds,
  soundEnabled: () => useSettings.getState().soundEffects,
  random: Math.random,
  later: (fn, ms) => {
    setTimeout(fn, ms);
  },
});
