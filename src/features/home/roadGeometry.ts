import { roadSizes, sizes } from '@/ui/tokens';

/** One row per lesson. The bottom row is the first lesson in reading order. */
export function roadStops(count: number, width: number, height: number) {
  const centre = width / 2;
  const swing = Math.min(width / 4, Math.max(0, centre - sizes.touchTarget));
  const at = (i: number) => centre + Math.round(Math.sin((-i * Math.PI) / 2)) * swing;
  const middle = height / 2;

  return Array.from({ length: count }, (_, i) => {
    const x = at(i);
    const bottom = i === 0 ? centre : (x + at(i - 1)) / 2;
    const top = i === count - 1 ? centre : (x + at(i + 1)) / 2;

    // Vertical tangent at the lamp. At a row boundary the two control points
    // mirror each other, so the halves meet with the same slope.
    function half(edge: number, y: number, end: boolean) {
      const control = end ? edge : (x + edge) / 2;
      const dy = (y - middle) / 3;
      const curve = `M ${x} ${middle} C ${x} ${middle + dy} ${control} ${y - dy} ${edge} ${y}`;
      // Extend past the clip edge, so a diagonal stroke fills both corners.
      const next = 2 * edge - x;
      return end ? curve : curve + ` S ${next} ${y + 2 * dy} ${next} ${y + 3 * dy}`;
    }
    return {
      x,
      top,
      bottom,
      behind: half(bottom, height, i === 0),
      ahead: half(top, 0, i === count - 1),
    };
  });
}

export type RoadStop = ReturnType<typeof roadStops>[number];

/**
 * One road width for every piece: the lamp rows, the strip behind a level card, the stub under the
 * sunrise and the start below the first lamp. All are centred on the same line, so every join meets
 * edge to edge.
 */
export const roadWidth = { edge: roadSizes.track + 2 * roadSizes.rim, fill: roadSizes.track };

/** How far the lit road fades into the unlit road below the hero. */
export const roadFade = roadSizes.track;

/** A small, fixed hash: the same tree for the same lamp on every render and every phone. */
function hash(level: number, number: number, salt: number) {
  let h = (level * 73856093) ^ (number * 19349663) ^ (salt * 83492791);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 0xffffffff;
}

/**
 * D85, by day: the olive tree beside a lamp, on the side away from the road. Its place and size
 * vary a little per lamp, so the trees don't stand in a straight column, but never jump.
 */
export function treeOf(level: number, number: number, stopX: number, width: number, height: number) {
  const fromEdge = width * (0.08 + 0.1 * hash(level, number, 1));
  return {
    x: stopX > width / 2 ? fromEdge : width - fromEdge,
    y: height * (0.52 + 0.2 * hash(level, number, 2)),
    scale: 0.8 + 0.35 * hash(level, number, 3),
  };
}
