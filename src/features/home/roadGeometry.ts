import { sizes } from '@/ui/tokens';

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
