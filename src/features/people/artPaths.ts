import type { ArtShape, ArtTone } from './personArt';

/* Small helpers that write SVG path data for the person logos (48 × 48 grid). Numbers are rounded
   to one decimal so the paths stay short and stable. */

const n = (x: number) => String(Math.round(x * 10) / 10);
const pt = (x: number, y: number) => `${n(x)} ${n(y)}`;

/** A closed polygon through the points. */
export const poly = (points: readonly (readonly [number, number])[]) =>
  `M${points.map(([x, y]) => pt(x, y)).join('L')}Z`;

/** A full circle as two arcs. */
export const circle = (cx: number, cy: number, r: number) =>
  `M${pt(cx - r, cy)}A${n(r)} ${n(r)} 0 1 0 ${pt(cx + r, cy)}A${n(r)} ${n(r)} 0 1 0 ${pt(cx - r, cy)}Z`;

/** An ellipse turned by `deg` degrees. */
export function ellipse(cx: number, cy: number, rx: number, ry: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  const dx = rx * Math.cos(a);
  const dy = rx * Math.sin(a);
  const arc = `A${n(rx)} ${n(ry)} ${n(deg)} 1 0`;
  return `M${pt(cx - dx, cy - dy)}${arc} ${pt(cx + dx, cy + dy)}${arc} ${pt(cx - dx, cy - dy)}Z`;
}

/** A five-pointed star. */
export function star(cx: number, cy: number, outer: number, inner: number) {
  const points: [number, number][] = [];
  for (let k = 0; k < 10; k++) {
    const r = k % 2 === 0 ? outer : inner;
    const a = ((-90 + k * 36) * Math.PI) / 180;
    points.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return poly(points);
}

/** A flame (or a drop when it points up) standing on (cx, base), `h` tall and `w` half-wide. */
export function flame(cx: number, base: number, h: number, w: number) {
  const tip = base - h;
  const side = base - w;
  return (
    `M${pt(cx, tip)}C${pt(cx + w * 0.3, tip + h * 0.4)} ${pt(cx + w, side - w * 0.8)} ${pt(cx + w, side)}` +
    `A${n(w)} ${n(w)} 0 0 1 ${pt(cx - w, side)}` +
    `C${pt(cx - w, side - w * 0.8)} ${pt(cx - w * 0.3, tip + h * 0.4)} ${pt(cx, tip)}Z`
  );
}

/** A thick coloured line with an ink edge: the edge under, the colour on top. */
export const bar = (d: string, tone: ArtTone, width: number): ArtShape[] => [
  { d, stroke: 'ink', width: width + 3 },
  { d, stroke: tone, width },
];
