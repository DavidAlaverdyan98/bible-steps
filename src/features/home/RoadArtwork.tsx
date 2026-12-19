import { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { heroColors, roadColors as c, roadSizes as size } from '@/ui/tokens';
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

export const ClayLamp = memo(function ClayLamp({ lit }: { lit: boolean }) {
  const rim = lit ? c.base : c.coldBase;
  return (
    <Svg width={size.lamp} height={size.lamp} viewBox="0 0 72 72" accessible={false}>
      <Ellipse cx="31" cy="56" rx="20" ry="4" fill={c.sky} opacity={0.2} />
      <Path
        d="M17 41 C0 40 2 24 13 29 C18 32 9 34 12 36"
        stroke={rim}
        strokeWidth={4}
        fill="none"
        strokeLinecap="round"
      />
      <Path d="M10 39 Q21 27 42 34 L66 28 Q64 39 50 44 C44 62 14 61 10 39Z" fill={rim} />
      <Path
        d="M10 39 Q20 24 43 32 L64 28 Q69 28 65 33 L49 40 C43 56 12 54 10 39Z"
        fill={lit ? c.clay : c.cold}
      />
      <Path
        d="M15 37 Q24 29 41 34 L59 31"
        stroke={lit ? c.lip : c.muted}
        opacity={0.74}
        strokeWidth={2}
        fill="none"
        strokeLinecap="round"
      />
      <Path d="M59 30 l3 -6" stroke={rim} strokeWidth={3} strokeLinecap="round" />
      {lit && (
        <>
          <Path
            d="M61 4 C61 10 52 15 54 22 C57 32 72 27 68 17 Q67 13 61 4Z"
            fill={heroColors.flameOuter}
          />
          <Path d="M62 12 Q62 15 58 20 C54 28 68 29 65 21Z" fill={heroColors.flameMiddle} />
          <Path d="M62 18 Q54 28 63 26 Q66 25 62 18Z" fill={heroColors.flameCore} />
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
