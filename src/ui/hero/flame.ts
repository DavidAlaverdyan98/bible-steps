/* The flame is the streak (docs/hero/HERO-SPEC.md, D36). Heights are in the hero's drawing units
   (viewBox -10 0 220 215); the flame stands on the collar at (100, 90). */

export const FLAME_BASE = { x: 100, y: 90 } as const;
const MIN = 14;
const MAX = 92;

/** h = 14 + 78 × min(1, ln(1 + streak) / ln(101)): an ember at 0 days, full at 100+. */
export function flameHeight(streak: number): number {
  const days = Math.max(0, streak);
  return MIN + (MAX - MIN) * Math.min(1, Math.log(1 + days) / Math.log(101));
}

/** How a mood changes the flame for a moment (or, for sleepy, while it lasts). */
export const MOOD_FLAME = {
  cheer: { scale: 1.25, lean: 0, holds: false },
  oops: { scale: 0.8, lean: -0.18, holds: false },
  sleepy: { scale: 0.4, lean: 0, holds: true },
} as const;

/** A grace day covered a missed day and no goal was met since: slightly dimmer (spec). */
export const DIM_FLAME_OPACITY = 0.85;

// One teardrop: tip, shoulder control (a, y1), half width hw, side control y2, the bottom arc
// (centre yc, radius ry). Measured from the four streak drawings in docs/hero/.
type Drop = [tip: number, a: number, y1: number, hw: number, y2: number, yc: number, ry: number];
type Shape = { h: number; drops: [outer: Drop, middle: Drop, core: Drop] };

/** The full flame (100+ days), also the answer above the top of the table. */
const FULL_DROPS: Shape['drops'] = [
  [-2, 9, 27.4, 30, 42.2, 62.4, 27.6],
  [23.8, 5.8, 43.8, 19.2, 53.8, 67.6, 18.8],
  [51.4, 3.1, 62, 10.2, 67.3, 74.5, 9.9],
];

const SHAPES: Shape[] = [
  {
    h: 14, // hero-streak-0-ember.svg
    drops: [
      [76, 2.1, 80.5, 7, 82.7, 85.8, 4.2],
      [79.9, 1.3, 83, 4.5, 84.5, 86.6, 2.9],
      [84.1, 0.7, 85.7, 2.4, 86.5, 87.6, 1.5],
    ],
  },
  {
    h: 36, // hero-streak-3.svg
    drops: [
      [54, 4.5, 65.5, 15, 71.3, 79.2, 10.8],
      [64.1, 2.9, 71.9, 9.6, 75.8, 81.2, 7.3],
      [74.9, 1.5, 79, 5.1, 81.1, 84, 3.9],
    ],
  },
  {
    h: 62, // hero-streak-30.svg
    drops: [
      [28, 6.6, 47.8, 22, 57.8, 71.4, 18.6],
      [45.4, 4.2, 58.9, 14.1, 65.6, 74.9, 12.6],
      [64, 2.2, 71.1, 7.5, 74.7, 79.6, 6.7],
    ],
  },
  { h: 92, drops: FULL_DROPS }, // hero-streak-100.svg
];

const mix = (a: Drop, b: Drop, t: number): Drop =>
  a.map((v, i) => v + ((b[i] ?? v) - v) * t) as Drop;

function dropsFor(h: number): Shape['drops'] {
  const clamped = Math.min(MAX, Math.max(MIN, h));
  for (let i = 1; i < SHAPES.length; i++) {
    const lo = SHAPES[i - 1];
    const hi = SHAPES[i];
    if (lo && hi && clamped <= hi.h) {
      const t = (clamped - lo.h) / (hi.h - lo.h);
      return [
        mix(lo.drops[0], hi.drops[0], t),
        mix(lo.drops[1], hi.drops[1], t),
        mix(lo.drops[2], hi.drops[2], t),
      ];
    }
  }
  return FULL_DROPS;
}

const f = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

function dropPath([tip, a, y1, hw, y2, yc, ry]: Drop): string {
  const x = FLAME_BASE.x;
  return (
    `M${f(x)} ${f(tip)} C${f(x + a)} ${f(y1)} ${f(x + hw)} ${f(y2)} ${f(x + hw)} ${f(yc)} ` +
    `A${f(hw)} ${f(ry)} 0 0 1 ${f(x - hw)} ${f(yc)} ` +
    `C${f(x - hw)} ${f(y2)} ${f(x - a)} ${f(y1)} ${f(x)} ${f(tip)}Z`
  );
}

/** The three teardrops (outer, middle, core) of a flame of height `h`. */
export function flamePaths(h: number): [outer: string, middle: string, core: string] {
  const [outer, middle, core] = dropsFor(h);
  return [dropPath(outer), dropPath(middle), dropPath(core)];
}
