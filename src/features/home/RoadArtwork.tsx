import { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/ui/theme';
import { roadSizes as size, type RoadColors } from '@/ui/tokens';
import type { RoadStop } from './roadGeometry';

function Stars({
  c,
  seed,
  width,
  height,
}: {
  c: RoadColors;
  seed: number;
  width: number;
  height: number;
}) {
  return Array.from({ length: 9 }, (_, i) => {
    const n = seed * 11 + i;
    return (
      <Circle
        key={i}
        cx={(((n * 37 + 13) % 101) * width) / 101}
        cy={(((n * 17 + i * i * 3) % 97) * height) / 97}
        r={n % 5 === 0 ? 1.6 : 0.9}
        fill={c.star}
        opacity={0.35 + (n % 4) * 0.15}
      />
    );
  });
}

export type Land = 'sky' | 'far' | 'near';

/**
 * S05 by day: each level is one morning landscape. From the bottom: near green hills for the
 * first two lamps, far sandy hills up to the fifth, then open sky up to the sun.
 */
export function landOf(number: number): Land {
  return number <= 2 ? 'near' : number <= 5 ? 'far' : 'sky';
}

function landColor(c: RoadColors, land: Land) {
  return land === 'near' ? c.hillNear : land === 'far' ? c.hillFar : c.sky;
}

/** A simple olive tree: a short trunk and a round, soft canopy. */
function OliveTree({ c, x, y }: { c: RoadColors; x: number; y: number }) {
  return (
    <G>
      <Rect x={x - 1.5} y={y} width={3} height={12} rx={1.5} fill={c.treeTrunk} />
      <Ellipse cx={x} cy={y - 2} rx={11} ry={7} fill={c.treeLeaf} />
      <Ellipse cx={x - 6} cy={y + 1} rx={6} ry={4.5} fill={c.treeLeaf} />
      <Ellipse cx={x + 6} cy={y + 1} rx={6} ry={4.5} fill={c.treeLeaf} />
    </G>
  );
}

/** The day landscape behind one row: its hill colour, a soft ridge where the land changes, a tree. */
function Landscape({
  c,
  number,
  last,
  stop,
  width,
  height,
}: {
  c: RoadColors;
  number: number;
  last: boolean;
  stop: RoadStop;
  width: number;
  height: number;
}) {
  const land = landOf(number);
  const above = last ? 'sky' : landOf(number + 1);
  const y = height * 0.4;
  const a = height * 0.14 * (number % 2 === 0 ? 1 : -1);
  // The area above the ridge shows the land behind; the ridge itself is two soft hills.
  const ridge = `M 0 0 H ${width} V ${y - a / 2} C ${width * 0.7} ${y + a} ${width * 0.45} ${y - a} ${width * 0.25} ${y} S 0 ${y + a / 2} 0 ${y} Z`;
  const treeX = stop.x > width / 2 ? width * 0.14 : width * 0.86;
  return (
    <G>
      {land !== 'sky' && <Rect width={width} height={height} fill={landColor(c, land)} />}
      {above !== land && land !== 'sky' && <Path d={ridge} fill={landColor(c, above)} />}
      {land !== 'sky' && <OliveTree c={c} x={treeX} y={height * 0.62} />}
    </G>
  );
}

function Track({ c, d, lit }: { c: RoadColors; d: string; lit: boolean }) {
  return (
    <G fill="none">
      <Path d={d} strokeWidth={size.track + 2 * size.rim} stroke={lit ? c.sandEdge : c.trailEdge} />
      <Path d={d} strokeWidth={size.track} stroke={lit ? c.sand : c.trail} />
    </G>
  );
}

type SegmentProps = {
  width: number;
  height: number;
  stop: RoadStop;
  /** The lesson's number in its level (1 at the bottom). */
  number: number;
  /** The level's last lesson, just below the sun. */
  last: boolean;
  behind: boolean;
  ahead: boolean;
  glow: 'current' | 'done' | 'none';
};

/** Fixed artwork. Adjacent rows clip copies of the same cubic at their shared edge. */
export const RoadSegment = memo(function RoadSegment({
  width,
  height,
  stop,
  number,
  last,
  behind,
  ahead,
  glow,
}: SegmentProps) {
  const { scheme, road: c } = useTheme();
  const radius = (glow === 'current' ? size.heroGlow : size.glow) / 2;
  return (
    <Svg width={width} height={height} pointerEvents="none" accessible={false}>
      {scheme === 'dark' ? (
        <Stars c={c} seed={number} width={width} height={height} />
      ) : (
        <Landscape c={c} number={number} last={last} stop={stop} width={width} height={height} />
      )}
      <Track c={c} d={stop.ahead} lit={ahead} />
      <Track c={c} d={stop.behind} lit={behind} />
      {glow !== 'none' && (
        <>
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={c.glow} stopOpacity={0.74} />
              <Stop offset="0.48" stopColor={c.glow} stopOpacity={0.26} />
              <Stop offset="1" stopColor={c.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Ellipse
            cx={stop.x}
            cy={height / 2}
            rx={radius}
            ry={Math.min(height / 2, radius)}
            fill="url(#halo)"
          />
        </>
      )}
    </Svg>
  );
});

/** The level's end: a rising sun at night's end, or the morning sun by day. */
export function Sunrise({ lit }: { lit: boolean }) {
  const { road: c } = useTheme();
  return (
    <Svg width={size.sunrise} height={size.sunrise * 0.6} viewBox="0 0 100 60" accessible={false}>
      <Rect x="22" y="44" width="56" height="16" fill={lit ? c.sandEdge : c.trailEdge} />
      <Rect x="27" y="44" width="46" height="16" fill={lit ? c.sand : c.trail} />
      <Path d="M12 44 A38 38 0 0 1 88 44 Z" fill={c.sunrise} />
      <Path
        d="M19 31 A34 34 0 0 1 52 10"
        fill="none"
        stroke={c.glow}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <Rect x="1" y="42" width="98" height="4" rx="2" fill={c.horizon} />
    </Svg>
  );
}
