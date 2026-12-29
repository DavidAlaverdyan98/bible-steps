import { NEW_TESTAMENT_ART } from './personArtNew';
import { OLD_TESTAMENT_ART } from './personArtOld';

/* People of the Bible logos (D98): one simple symbol per person, drawn on a 48 × 48 grid. Never a
   face or a figure (AGENTS.md 9), only an object from the person's story. Pure data, so the app
   (PersonIcon) and the preview page (scripts/people-icons-preview.ts) draw the same thing. */

/** The few colours a logo uses; each theme gives its own (personIconColors in src/ui/tokens.ts). */
export type ArtTone = 'ink' | 'paper' | 'accent' | 'water' | 'leaf' | 'flame' | 'shadow';

/** One path: filled, outlined, or both. Strokes are round-capped and round-joined. */
export type ArtShape = { d: string; fill?: ArtTone; stroke?: ArtTone; width?: number };

export type PersonArt = readonly ArtShape[];

const harp: PersonArt = [
  // Frame: pillar, curved neck, soundboard.
  { d: 'M12 9Q24 3 30 12Q34 19 38 16L16 41H12Z', fill: 'paper' },
  {
    d: 'M17 8.6V39.9M21 8.1V35.3M25 9V30.8M29 12.2V26.2M33 17.3V21.7',
    stroke: 'accent',
    width: 1.8,
  },
  { d: 'M38 16L16 41', stroke: 'accent', width: 5 },
  { d: 'M12 41V9Q24 3 30 12Q34 19 38 16', stroke: 'ink', width: 3.5 },
  { d: 'M9 41.5H19', stroke: 'ink', width: 3.5 },
];

const ark: PersonArt = [
  { d: 'M4 43Q8 40 12 43T20 43T28 43T36 43T44 43', stroke: 'water', width: 2.5 },
  { d: 'M14 28V20H34V28', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M11 21L24 12L37 21Z', fill: 'accent', stroke: 'ink', width: 2.5 },
  { d: 'M22 22H26V26H22Z', fill: 'ink' },
  { d: 'M5 28H43L37 38Q24 41 11 38Z', fill: 'accent', stroke: 'ink', width: 2.5 },
  { d: 'M9 33H39', stroke: 'ink', width: 1.8 },
];

const tablets: PersonArt = [
  { d: 'M6 41V16Q6 8 14.5 8Q23 8 23 16V41Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M25 41V16Q25 8 33.5 8Q42 8 42 16V41Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  // Lines of writing, never letters or numbers (R14).
  {
    d: 'M10.5 19H18.5M10.5 25H18.5M10.5 31H18.5M10.5 37H15.5M29.5 19H37.5M29.5 25H37.5M29.5 31H37.5M29.5 37H34.5',
    stroke: 'accent',
    width: 2.5,
  },
];

const lily: PersonArt = [
  { d: 'M24 26V44', stroke: 'leaf', width: 2.5 },
  { d: 'M24 39C18 37 14 33 13 28C19 30 22 34 24 39Z', fill: 'leaf' },
  { d: 'M24 35C30 33 34 29 35 24C29 26 26 30 24 35Z', fill: 'leaf' },
  { d: 'M24 26C17 26 10 22 8 15C14 15 21 19 24 26Z', fill: 'paper', stroke: 'ink', width: 2.2 },
  { d: 'M24 26C31 26 38 22 40 15C34 15 27 19 24 26Z', fill: 'paper', stroke: 'ink', width: 2.2 },
  { d: 'M24 26C19 18 21 9 24 5C27 9 29 18 24 26Z', fill: 'paper', stroke: 'ink', width: 2.2 },
  { d: 'M24 25L20.5 18M24 25L27.5 18', stroke: 'accent', width: 1.6 },
  {
    d: 'M19 17.5a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M25.8 17.5a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0',
    fill: 'accent',
  },
];

/** Logos by the `icon` name in content/people.json. A name not drawn has none. */
export const PERSON_ART: Readonly<Record<string, PersonArt>> = {
  ...OLD_TESTAMENT_ART,
  ...NEW_TESTAMENT_ART,
  harp,
  ark,
  tablets,
  lily,
};
