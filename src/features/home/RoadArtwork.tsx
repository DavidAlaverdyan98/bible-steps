import { memo } from 'react';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import { useTheme } from '@/ui/theme';
import { roadSizes as size, type RoadColors } from '@/ui/tokens';
import { roadFade, roadWidth, treeOf, type RoadStop } from './roadGeometry';
import { Track } from './RoadTrack';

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

export function landColor(c: RoadColors, land: Land) {
  return land === 'near' ? c.hillNear : land === 'far' ? c.hillFar : c.sky;
}

/** A simple olive tree at (0, 0): a short trunk and a round, soft canopy. */
function OliveTree({ c, x, y, scale }: { c: RoadColors; x: number; y: number; scale: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${scale})`}>
      <Rect x={-1.5} y={0} width={3} height={12} rx={1.5} fill={c.treeTrunk} />
      <Ellipse cx={0} cy={-2} rx={11} ry={7} fill={c.treeLeaf} />
      <Ellipse cx={-6} cy={1} rx={6} ry={4.5} fill={c.treeLeaf} />
      <Ellipse cx={6} cy={1} rx={6} ry={4.5} fill={c.treeLeaf} />
    </G>
  );
}

/** The day landscape behind one row: its hill colour, a soft ridge where the land changes, a tree. */
function Landscape({
  c,
  level,
  number,
  last,
  stop,
  width,
  height,
}: {
  c: RoadColors;
  level: number;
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
  const tree = treeOf(level, number, stop.x, width, height);
  return (
    <G>
      {land !== 'sky' && <Rect width={width} height={height} fill={landColor(c, land)} />}
      {above !== land && land !== 'sky' && <Path d={ridge} fill={landColor(c, above)} />}
      {land !== 'sky' && <OliveTree c={c} {...tree} />}
    </G>
  );
}

type SegmentProps = {
  width: number;
  height: number;
  stop: RoadStop;
  /** The level, so each lamp's tree keeps its own place. */
  level: number;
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
  level,
  number,
  last,
  behind,
  ahead,
  glow,
}: SegmentProps) {
  const { scheme, road: c } = useTheme();
  const radius = (glow === 'current' ? size.heroGlow : size.glow) / 2;
  const middle = height / 2;
  // Lit behind, unlit ahead (the current lamp): the unlit road runs on under the lit half, which
  // fades in below the hero. No flat cut where the two meet.
  const join = behind && !ahead;
  return (
    <Svg width={width} height={height} pointerEvents="none" accessible={false}>
      {scheme === 'dark' ? (
        <Stars c={c} seed={number} width={width} height={height} />
      ) : (
        <Landscape
          c={c}
          level={level}
          number={number}
          last={last}
          stop={stop}
          width={width}
          height={height}
        />
      )}
      <Track c={c} d={stop.ahead} lit={ahead} />
      {join && <Track c={c} d={stop.behind} lit={false} />}
      <Track
        c={c}
        d={stop.behind}
        lit={behind}
        fade={join ? { from: middle, to: middle + roadFade } : undefined}
      />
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
            cy={middle}
            rx={radius}
            ry={Math.min(middle, radius)}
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
  const width = size.sunrise;
  const height = width * 0.6;
  // The sun is drawn on a 100 × 60 grid; the road under it is not scaled, so it has the road's
  // own width and meets the lamp row below edge to edge.
  const k = width / 100;
  const ground = 44 * k;
  return (
    <Svg width={width} height={height} accessible={false}>
      <Rect
        testID="sunrise-road-edge"
        x={(width - roadWidth.edge) / 2}
        y={ground}
        width={roadWidth.edge}
        height={height - ground}
        fill={lit ? c.sandEdge : c.trailEdge}
      />
      <Rect
        testID="sunrise-road-fill"
        x={(width - roadWidth.fill) / 2}
        y={ground}
        width={roadWidth.fill}
        height={height - ground}
        fill={lit ? c.sand : c.trail}
      />
      <G transform={`scale(${k})`}>
        <Path d="M12 44 A38 38 0 0 1 88 44 Z" fill={c.sunrise} />
        <Path
          d="M19 31 A34 34 0 0 1 52 10"
          fill="none"
          stroke={c.glow}
          strokeWidth={4}
          strokeLinecap="round"
        />
        <Rect x="1" y="42" width="98" height="4" rx="2" fill={c.horizon} />
      </G>
    </Svg>
  );
}
