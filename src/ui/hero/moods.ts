/** The hero's moods (D36, docs/hero/HERO-SPEC.md). */
export const HERO_MOODS = [
  'idle',
  'wave',
  'happy',
  'cheer',
  'oops',
  'thinking',
  'reading',
  'sleepy',
] as const;

export type HeroMood = (typeof HERO_MOODS)[number];
export type HeroSize = 's' | 'road' | 'roadCurrent' | 'streak' | 'm' | 'l';
