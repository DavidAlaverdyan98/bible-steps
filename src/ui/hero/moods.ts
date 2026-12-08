/** The hero's moods (D36). The order is the Rive `mood` input number used from Step 3. */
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
export type HeroSize = 's' | 'm' | 'l' | 'xl';

/** The number the Rive state machine `Main` expects for a mood (Step 3). */
export function heroMoodIndex(mood: HeroMood): number {
  return HERO_MOODS.indexOf(mood);
}
