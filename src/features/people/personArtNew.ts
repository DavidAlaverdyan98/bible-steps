import { bar, circle } from './artPaths';
import type { PersonArt } from './personArt';

/* Logos for the people of the New Testament (D96). Objects only, never a face or a figure. */

const river: PersonArt = [
  {
    d: 'M17 4Q29 14 19 24Q9 34 21 44H35Q23 34 33 24Q43 14 31 4Z',
    fill: 'water',
    stroke: 'ink',
    width: 2.2,
  },
  { d: 'M24 9Q27 12 25 15M23 33Q21 36 24 39', stroke: 'paper', width: 2 },
  { d: 'M7 44V27M11 44V22M40 44V25', stroke: 'leaf', width: 2.5 },
  { d: 'M7 29V24M11 24V18M40 27V21', stroke: 'ink', width: 4 },
];

const carpenterTools: PersonArt = [
  // A hammer above a saw, side by side (not crossed, unlike Peter's keys).
  ...bar('M18 14H42', 'accent', 3.5),
  { d: 'M6 8H18V20H6Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M6 28H34L34 38H6Z', fill: 'paper', stroke: 'ink', width: 2.2 },
  {
    d: 'M6 38L8 41L10 38L12 41L14 38L16 41L18 38L20 41L22 38L24 41L26 38L28 41L30 38L32 41L34 38',
    stroke: 'ink',
    width: 1.6,
  },
  { d: 'M34 25H43V41H34Z', fill: 'accent', stroke: 'ink', width: 2.5 },
  { d: 'M37 29H40V37H37Z', fill: 'shadow' },
];

const key = (bowX: number, bowY: number, tipX: number, tipY: number, tone: 'accent' | 'paper') => {
  const [ux, uy] = [
    (tipX - bowX) / Math.hypot(tipX - bowX, tipY - bowY),
    (tipY - bowY) / Math.hypot(tipX - bowX, tipY - bowY),
  ];
  const [px, py] = [-uy, ux];
  const at = (t: number, s: number) =>
    `${(tipX - ux * t + px * s).toFixed(1)} ${(tipY - uy * t + py * s).toFixed(1)}`;
  return [
    ...bar(`M${at(Math.hypot(tipX - bowX, tipY - bowY) - 5, 0)}L${at(0, 0)}`, tone, 3),
    ...bar(`M${at(1.5, 0)}L${at(1.5, 6)}M${at(6, 0)}L${at(6, 5)}`, tone, 2.5),
    { d: circle(bowX, bowY, 5.5), fill: tone, stroke: 'ink' as const, width: 2.5 },
    { d: circle(bowX, bowY, 2), fill: 'ink' as const },
  ];
};

const keys: PersonArt = [...key(37, 37, 10, 10, 'paper'), ...key(11, 37, 38, 10, 'accent')];

const boat: PersonArt = [
  { d: 'M4 42Q10 38 16 42T28 42T40 42', stroke: 'water', width: 2.5 },
  { d: 'M22 30V5', stroke: 'ink', width: 3 },
  { d: 'M24.5 7L40 27H24.5Z', fill: 'paper', stroke: 'ink', width: 2.2 },
  // The net, hung over the side.
  { d: 'M7 27L19 25L17 38L9 37Z', fill: 'paper', stroke: 'ink', width: 1.8 },
  {
    d: 'M9.5 30.5L18 29.5M10 34L17.5 33.5M11 26.5L12.5 37.5M15 25.8L14.5 37.8',
    stroke: 'ink',
    width: 1.4,
  },
  { d: 'M4 30H44L37 39Q24 41 11 39Z', fill: 'accent', stroke: 'ink', width: 2.5 },
];

const house: PersonArt = [
  { d: 'M9 19H39V42H9Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M6 14H42V19H6Z', fill: 'accent', stroke: 'ink', width: 2.5 },
  { d: 'M12 14V10H20V14', fill: 'paper', stroke: 'ink', width: 2.2 },
  { d: 'M19 42V32A5 5 0 0 1 29 32V42Z', fill: 'accent', stroke: 'ink', width: 2.2 },
  { d: 'M13 24H17V29H13ZM31 24H35V29H31Z', fill: 'water', stroke: 'ink', width: 1.8 },
  { d: 'M4 42.5H44', stroke: 'ink', width: 3 },
];

const moon: PersonArt = [
  { d: 'M27 6A18 18 0 1 0 42 33A14 14 0 1 1 27 6Z', fill: 'accent', stroke: 'ink', width: 2.5 },
];

const emptyTomb: PersonArt = [
  { d: 'M3 43Q5 13 24 11Q40 13 43 43Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M10 43V31A7 7 0 0 1 24 31V43Z', fill: 'shadow', stroke: 'ink', width: 2.2 },
  { d: circle(34, 35, 8), fill: 'accent', stroke: 'ink', width: 2.5 },
  { d: 'M30 32Q34 30 38 33', stroke: 'ink', width: 1.6 },
  { d: 'M2 43.5H46', stroke: 'ink', width: 3 },
];

const letter: PersonArt = [
  { d: 'M8 8H28L34 14V43H8Z', fill: 'paper', stroke: 'ink', width: 2.5 },
  { d: 'M28 8V14H34', stroke: 'ink', width: 2 },
  { d: 'M13 19H27M13 25H27M13 31H22', stroke: 'ink', width: 1.8 },
  { d: circle(16, 38, 3.5), fill: 'flame', stroke: 'ink', width: 1.8 },
  // A reed pen across the page.
  ...bar('M27 38L42 9', 'accent', 3),
  { d: 'M27 38L25.5 43L29.7 39.4', fill: 'ink', stroke: 'ink', width: 1.6 },
];

export const NEW_TESTAMENT_ART: Readonly<Record<string, PersonArt>> = {
  river,
  'carpenter-tools': carpenterTools,
  keys,
  boat,
  house,
  moon,
  'empty-tomb': emptyTomb,
  letter,
};
