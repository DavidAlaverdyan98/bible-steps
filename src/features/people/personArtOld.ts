import { bar, circle, ellipse, flame, poly, star } from './artPaths';
import type { PersonArt } from './personArt';
import { PROPHETS_ART } from './personArtProphets';

/* Logos for the people of the Old Testament (D98). Objects only, never a face or a figure. */

const leaf: PersonArt = [
  { d: 'M6 42L11 37', stroke: 'ink', width: 3 },
  { d: 'M10 38C7 23 17 9 39 8C41 28 27 41 10 38Z', fill: 'leaf', stroke: 'ink', width: 2.5 },
  { d: 'M10 38L33 14', stroke: 'ink', width: 2 },
  { d: 'M17 31L15 23M17 31L25 32.5M24 24L23 16M24 24L32 25', stroke: 'ink', width: 1.8 },
];

const stars: PersonArt = [
  { d: star(21, 22, 13, 5.5), fill: 'accent', stroke: 'ink', width: 2.2 },
  { d: star(38, 10, 5.5, 2.3), fill: 'accent', stroke: 'ink', width: 1.8 },
  { d: star(38, 32, 5, 2.1), fill: 'accent', stroke: 'ink', width: 1.8 },
  { d: star(13, 41, 4.5, 1.9), fill: 'accent', stroke: 'ink', width: 1.8 },
  { d: star(28, 42, 3.5, 1.5), fill: 'accent', stroke: 'ink', width: 1.6 },
];

const well: PersonArt = [
  { d: 'M13 25V9M35 25V9', stroke: 'ink', width: 3 },
  { d: 'M9 9H39', stroke: 'ink', width: 3.5 },
  { d: 'M24 9V17', stroke: 'ink', width: 1.8 },
  { d: 'M19.5 17H28.5L27.5 24H20.5Z', fill: 'accent', stroke: 'ink', width: 2 },
  { d: 'M9 26H39V40Q24 45 9 40Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M9 33H39M17 26V33M31 26V33M24 33V42.5', stroke: 'ink', width: 1.8 },
];

const ladder: PersonArt = [
  // Light at the top of the ladder: short rays, nothing like a head or a figure.
  {
    d: 'M24 2V6M14.5 4.5L17 7.5M33.5 4.5L31 7.5M10 10H13.5M38 10H34.5',
    stroke: 'accent',
    width: 2.5,
  },
  { d: 'M15.6 38H32.4M16.5 30H31.5M17.3 22H30.7M18.2 14H29.8', stroke: 'ink', width: 2.5 },
  { d: 'M15 44L19 10M33 44L29 10', stroke: 'ink', width: 3.5 },
];

/** A stripe across Joseph's robe, cut to its sides (they widen from 14–34 to 11–37). */
const robeBand = (top: number, bottom: number) => {
  const side = (y: number) => 3 * ((y - 19) / 25);
  return poly([
    [14 - side(top), top],
    [34 + side(top), top],
    [34 + side(bottom), bottom],
    [14 - side(bottom), bottom],
  ]);
};

const coat: PersonArt = [
  { d: 'M18 5L24 9L30 5L42 15L38 22L34 19L37 44H11L14 19L10 22L6 15Z', fill: 'paper' },
  { d: robeBand(22, 26.5), fill: 'accent' },
  { d: robeBand(29, 33.5), fill: 'water' },
  { d: robeBand(36, 40.5), fill: 'leaf' },
  { d: 'M8 18.5L11 21M40 18.5L37 21', stroke: 'flame', width: 3 },
  { d: 'M18 5L24 9L30 5L42 15L38 22L34 19L37 44H11L14 19L10 22L6 15Z', stroke: 'ink', width: 2.5 },
];

const horn: PersonArt = [
  {
    d: 'M8 42Q12 20 33 13L36 6Q44 9 43 19L37 20Q18 26 12 43Z',
    fill: 'accent',
    stroke: 'ink',
    width: 2.5,
  },
  { d: 'M33 13Q38 16 37 20M24 17.5Q27 20 26 23.5M16 26Q19 28 18 31.5', stroke: 'ink', width: 1.8 },
];

const torchInJar: PersonArt = [
  ...bar('M24 26V15', 'accent', 3),
  { d: 'M21 15H27', stroke: 'ink', width: 4 },
  { d: flame(24, 15, 15, 6.5), fill: 'flame', stroke: 'ink', width: 2 },
  { d: flame(24, 14.5, 7, 3), fill: 'accent' },
  { d: 'M16 26H32Q37 33 33 40Q24 45 15 40Q11 33 16 26Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M14 26H34', stroke: 'ink', width: 3.5 },
];

const pillars: PersonArt = [
  { d: 'M6 14L24 5L42 14Z', fill: 'accent', stroke: 'ink', width: 2.5 },
  { d: 'M8 14H40V19H8Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M11 19H18V40H11ZM30 19H37V40H30Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M7 40H41V44H7Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  {
    d: 'M22 14L25.5 16.5L23 19M14.5 24L13 28L15.5 31M33.5 26L35 30L32.5 33',
    stroke: 'ink',
    width: 1.8,
  },
];

const wheatGrains = (x: number, y: number, tilt: number) =>
  [0, 1, 2].flatMap((i) => [
    {
      d: ellipse(x - 2.6, y + i * 5, 3.4, 1.9, 300 + tilt),
      fill: 'accent' as const,
      stroke: 'ink' as const,
      width: 1.4,
    },
    {
      d: ellipse(x + 2.6, y + i * 5, 3.4, 1.9, 60 + tilt),
      fill: 'accent' as const,
      stroke: 'ink' as const,
      width: 1.4,
    },
  ]);

const wheat: PersonArt = [
  { d: 'M24 44V18M24 44Q20 30 13 20M24 44Q28 30 35 20', stroke: 'ink', width: 2.2 },
  ...wheatGrains(24, 6, 0),
  ...wheatGrains(12, 11, -20),
  ...wheatGrains(36, 11, 20),
  { d: 'M19.5 35H28.5', stroke: 'ink', width: 3 },
];

// Hannah and Samuel: a tall lampstand inside the doorway of the house of God, unlike the round
// lesson lamps on the road (no body, no handle).
const oilLamp: PersonArt = [
  { d: 'M9 44V21A15 15 0 0 1 39 21V44Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M24 41V24', stroke: 'ink', width: 2.5 },
  { d: 'M18 41H30', stroke: 'ink', width: 3 },
  { d: 'M17 23H31Q29 27.5 24 27.5Q19 27.5 17 23Z', fill: 'accent', stroke: 'ink', width: 2 },
  { d: flame(24, 22, 12, 4), fill: 'flame', stroke: 'ink', width: 1.8 },
];

const spear: PersonArt = [
  { d: circle(19, 29, 12), fill: 'accent', stroke: 'ink', width: 2.5 },
  { d: circle(19, 29, 4), fill: 'paper', stroke: 'ink', width: 2 },
  ...bar('M6 42L33 15', 'paper', 2.5),
  { d: 'M43 5L39.5 15L31 17L33 8.5Z', fill: 'paper', stroke: 'ink', width: 2.2 },
];

const bow: PersonArt = [
  { d: 'M15 5V43', stroke: 'ink', width: 1.6 },
  ...bar('M15 5Q37 24 15 43', 'accent', 3),
  { d: 'M7 24H38', stroke: 'ink', width: 2.5 },
  { d: 'M43 24L35 19.5V28.5Z', fill: 'ink' },
  { d: 'M8 24L4 19.5M8 24L4 28.5M12 24L8 19.5M12 24L8 28.5', stroke: 'ink', width: 2 },
];

const crown: PersonArt = [
  { d: 'M8 17L16 26L24 11L32 26L40 17L37 38H11Z', fill: 'accent', stroke: 'ink', width: 2.5 },
  { d: 'M11 32H37', stroke: 'ink', width: 2 },
  {
    d: circle(24, 35, 2.2) + circle(16, 35, 1.8) + circle(32, 35, 1.8),
    fill: 'paper',
    stroke: 'ink',
    width: 1.4,
  },
  {
    d: circle(8, 15, 2.4) + circle(24, 9, 2.4) + circle(40, 15, 2.4),
    fill: 'accent',
    stroke: 'ink',
    width: 1.8,
  },
];

const fire: PersonArt = [
  { d: flame(24, 30, 26, 11), fill: 'flame', stroke: 'ink', width: 2.5 },
  { d: flame(24, 30, 14, 5.5), fill: 'accent' },
  { d: 'M7 30H41V44H7Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M7 37H41M16 30V37M28 30V37M22 37V44M34 37V44', stroke: 'ink', width: 1.8 },
];

const oilJar: PersonArt = [
  {
    d: 'M12.5 24Q7 24 8 30Q9 34 13.5 34M35.5 24Q41 24 40 30Q39 34 34.5 34',
    stroke: 'ink',
    width: 2.5,
  },
  {
    d: 'M18 14H30V18Q36 22 36 31Q36 41 24 43Q12 41 12 31Q12 22 18 18Z',
    fill: 'paper',
    stroke: 'ink',
    width: 2.5,
  },
  { d: 'M12.2 24H35.8Q36 41 24 42.8Q12 41 12.2 24Z', fill: 'accent' },
  { d: 'M18 14H30V18Q36 22 36 31Q36 41 24 43Q12 41 12 31Q12 22 18 18Z', stroke: 'ink', width: 2.5 },
  { d: 'M16 14H32', stroke: 'ink', width: 3 },
  // Oil filling the jar and running over its rim (the widow's oil that did not run out).
  { d: 'M17 11.5H31Q31 15 29 15', stroke: 'accent', width: 3 },
  { d: 'M31 12Q33 16 33.5 19', stroke: 'accent', width: 2.5 },
  { d: flame(40, 22, 8, 3), fill: 'accent', stroke: 'ink', width: 1.6 },
];

export const OLD_TESTAMENT_ART: Readonly<Record<string, PersonArt>> = {
  ...PROPHETS_ART,
  leaf,
  stars,
  well,
  ladder,
  coat,
  horn,
  'torch-in-jar': torchInJar,
  pillars,
  wheat,
  'oil-lamp': oilLamp,
  spear,
  bow,
  crown,
  fire,
  'oil-jar': oilJar,
};
