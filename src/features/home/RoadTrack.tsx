import { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import type { RoadColors } from '@/ui/tokens';
import { roadWidth } from './roadGeometry';

/** A vertical fade from opaque at y1 to clear at y2 (an SVG gradient, so no new package). */
export function Fade({ id, color, y1, y2 }: { id: string; color: string; y1: number; y2: number }) {
  return (
    <LinearGradient id={id} x1="0" y1={y1} x2="0" y2={y2} gradientUnits="userSpaceOnUse">
      <Stop offset="0" stopColor={color} stopOpacity={1} />
      <Stop offset="1" stopColor={color} stopOpacity={0} />
    </LinearGradient>
  );
}

/**
 * Every piece of road is drawn here, with one width (roadWidth) on one centre line. `fade` makes
 * the piece clear at y `from` and solid at y `to`, so lit road melts into the unlit road under it.
 */
export function Track({
  c,
  d,
  lit,
  fade,
  cap = 'butt',
}: {
  c: RoadColors;
  d: string;
  lit: boolean;
  fade?: { from: number; to: number } | undefined;
  cap?: 'butt' | 'round';
}) {
  const edge = lit ? c.sandEdge : c.trailEdge;
  const fill = lit ? c.sand : c.trail;
  return (
    <G fill="none">
      {fade && (
        <Defs>
          <Fade id="fadeEdge" color={edge} y1={fade.to} y2={fade.from} />
          <Fade id="fadeFill" color={fill} y1={fade.to} y2={fade.from} />
        </Defs>
      )}
      <Path
        d={d}
        strokeWidth={roadWidth.edge}
        strokeLinecap={cap}
        stroke={fade ? 'url(#fadeEdge)' : edge}
      />
      <Path
        d={d}
        strokeWidth={roadWidth.fill}
        strokeLinecap={cap}
        stroke={fade ? 'url(#fadeFill)' : fill}
      />
    </G>
  );
}
