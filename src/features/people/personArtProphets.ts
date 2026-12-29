import { bar, circle, flame } from './artPaths';
import type { PersonArt } from './personArt';

/* Logos for the prophets and the exile (D98), from Jonah to Job. Objects only, never a face or a
   figure; Daniel's lion is an animal. */

const fish: PersonArt = [
  { d: 'M5 40Q11 36 17 40T29 40T41 40', stroke: 'water', width: 2.5 },
  { d: 'M5 22Q17 6 33 18L43 10V34L33 26Q17 38 5 22Z', fill: 'water', stroke: 'ink', width: 2.5 },
  { d: 'M17 15Q20.5 22 17 29', stroke: 'ink', width: 2 },
  { d: circle(11.5, 20, 1.8), fill: 'ink' },
];

const scroll: PersonArt = [
  { d: 'M10 12H38V36H10Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M15 18H33M15 24H33M15 30H27', stroke: 'ink', width: 1.8 },
  { d: 'M6 9H13V39H6ZM35 9H42V39H35Z', fill: 'accent', stroke: 'ink', width: 2.5 },
  { d: 'M9.5 4V9M9.5 39V44M38.5 4V9M38.5 39V44', stroke: 'ink', width: 3.5 },
];

const clayPot: PersonArt = [
  { d: 'M24 41V46', stroke: 'ink', width: 3.5 },
  { d: 'M6 38H42V42H6Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  {
    d: 'M16 13H32V16Q40 23 35 32Q31 37 24 37Q17 37 13 32Q8 23 16 16Z',
    fill: 'accent',
    stroke: 'ink',
    width: 2.5,
  },
  { d: 'M14 13H34', stroke: 'ink', width: 3.5 },
  { d: 'M12.5 25Q24 28 35.5 25', stroke: 'ink', width: 1.6 },
];

const wheelSpokes = [0, 45, 90, 135]
  .map((deg) => {
    const a = (deg * Math.PI) / 180;
    const [dx, dy] = [16 * Math.cos(a), 16 * Math.sin(a)];
    return `M${(24 - dx).toFixed(1)} ${(24 - dy).toFixed(1)}L${(24 + dx).toFixed(1)} ${(24 + dy).toFixed(1)}`;
  })
  .join('');

const wheelEyes = [22.5, 112.5, 202.5, 292.5]
  .map((deg) => {
    const a = (deg * Math.PI) / 180;
    return circle(24 + 18 * Math.cos(a), 24 + 18 * Math.sin(a), 2.4);
  })
  .join('');

const wheel: PersonArt = [
  { d: circle(24, 24, 18), fill: 'paper', stroke: 'ink', width: 3 },
  { d: wheelSpokes, stroke: 'ink', width: 1.8 },
  { d: circle(24, 24, 10), stroke: 'accent', width: 3.5 },
  { d: circle(24, 24, 3.5), fill: 'ink' },
  { d: wheelEyes, fill: 'accent', stroke: 'ink', width: 1.6 },
];

const maneTufts = Array.from({ length: 12 }, (_, k) => {
  const a = (k * 30 * Math.PI) / 180;
  return circle(24 + 14 * Math.cos(a), 25 + 14 * Math.sin(a), 6);
}).join('');

const lion: PersonArt = [
  { d: maneTufts, fill: 'accent', stroke: 'ink', width: 2 },
  { d: circle(24, 25, 15), fill: 'accent' },
  { d: circle(24, 26, 10.5), fill: 'paper', stroke: 'ink', width: 2.2 },
  { d: circle(20, 23, 1.6) + circle(28, 23, 1.6), fill: 'ink' },
  { d: 'M21.5 27.5H26.5L24 30.5Z', fill: 'ink' },
  {
    d: 'M24 30.5V32M24 32Q21.5 34.5 19.5 32.5M24 32Q26.5 34.5 28.5 32.5',
    stroke: 'ink',
    width: 1.6,
  },
];

const flames: PersonArt = [
  { d: 'M5 43H43', stroke: 'ink', width: 3 },
  { d: flame(11, 42, 20, 5.5), fill: 'flame', stroke: 'ink', width: 2.2 },
  { d: flame(37, 42, 20, 5.5), fill: 'flame', stroke: 'ink', width: 2.2 },
  { d: flame(24, 42, 30, 6.5), fill: 'flame', stroke: 'ink', width: 2.2 },
  { d: flame(11, 41, 9, 2.4) + flame(37, 41, 9, 2.4) + flame(24, 41, 13, 3), fill: 'accent' },
];

const royalRing: PersonArt = [
  ...bar(circle(24, 31, 11), 'accent', 4),
  { d: 'M17 16L20.5 9H27.5L31 16L24 23Z', fill: 'water', stroke: 'ink', width: 2.2 },
  { d: 'M17 16H31M24 23L21 16L24 9L27 16Z', stroke: 'ink', width: 1.4 },
];

const wall: PersonArt = [
  { d: 'M5 43V15H11V20H17V15H23V20H29V15H35V20H43V43Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  {
    d: 'M5 28H43M5 36H43M14 20V28M26 20V28M38 20V28M20 28V36M32 28V36M11 36V43M26 36V43M37 36V43',
    stroke: 'ink',
    width: 1.8,
  },
  { d: 'M20 43V40A4 4 0 0 1 28 40V43Z', fill: 'accent' },
];

const stormCloud: PersonArt = [
  {
    d: 'M11 29A7 7 0 0 1 12 15A10 10 0 0 1 31 12A8.5 8.5 0 0 1 37 29Z',
    fill: 'paper',
    stroke: 'ink',
    width: 2.5,
  },
  { d: 'M26 26L19 37H25L21 46L33 32H26.5L30 26Z', fill: 'accent', stroke: 'ink', width: 2 },
  { d: 'M12 34L9.5 40M17 34L14.5 40M36 34L33.5 40', stroke: 'water', width: 2.5 },
];

export const PROPHETS_ART: Readonly<Record<string, PersonArt>> = {
  fish,
  scroll,
  'clay-pot': clayPot,
  wheel,
  lion,
  flames,
  'royal-ring': royalRing,
  wall,
  'storm-cloud': stormCloud,
};
