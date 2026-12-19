import { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { roadColors as c, roadSizes as size } from '@/ui/tokens';
import type { RoadStop } from './roadGeometry';

function Stars({ seed, width, height }: { seed: number; width: number; height: number }) {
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

function Track({ d, lit }: { d: string; lit: boolean }) {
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
  seed: number;
  behind: boolean;
  ahead: boolean;
  glow: 'current' | 'done' | 'none';
};

/** Fixed artwork. Adjacent rows clip copies of the same cubic at their shared edge. */
export const RoadSegment = memo(function RoadSegment({
  width,
  height,
  stop,
  seed,
  behind,
  ahead,
  glow,
}: SegmentProps) {
  const radius = (glow === 'current' ? size.heroGlow : size.glow) / 2;
  return (
    <Svg width={width} height={height} pointerEvents="none" accessible={false}>
      <Stars seed={seed} width={width} height={height} />
      <Track d={stop.ahead} lit={ahead} />
      <Track d={stop.behind} lit={behind} />
      {glow !== 'none' && (
        <>
          <Defs>
            <RadialGradient id="halo" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={c.gold} stopOpacity={0.74} />
              <Stop offset="0.48" stopColor={c.gold} stopOpacity={0.26} />
              <Stop offset="1" stopColor={c.gold} stopOpacity={0} />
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

export function Sunrise({ lit }: { lit: boolean }) {
  return (
    <Svg width={size.sunrise} height={size.sunrise * 0.6} viewBox="0 0 100 60" accessible={false}>
      <Rect x="22" y="44" width="56" height="16" fill={lit ? c.sandEdge : c.trailEdge} />
      <Rect x="27" y="44" width="46" height="16" fill={lit ? c.sand : c.trail} />
      <Path d="M12 44 A38 38 0 0 1 88 44 Z" fill={c.sunrise} />
      <Path
        d="M19 31 A34 34 0 0 1 52 10"
        fill="none"
        stroke={c.gold}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <Rect x="1" y="42" width="98" height="4" rx="2" fill={c.horizon} />
    </Svg>
  );
}
