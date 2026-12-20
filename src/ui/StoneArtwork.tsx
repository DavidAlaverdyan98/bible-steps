import { memo } from 'react';
import Svg, { Ellipse, Path } from 'react-native-svg';

import { useRoadColors } from './theme';
import { heroColors, roadSizes as size } from './tokens';

export const ClayLamp = memo(function ClayLamp({
  lit,
  size: px = size.lamp,
}: {
  lit: boolean;
  /** Smaller on Me's week row. */
  size?: number | '100%';
}) {
  const c = useRoadColors();
  const rim = lit ? c.base : c.coldBase;
  return (
    <Svg width={px} height={px} viewBox="0 0 72 72" accessible={false}>
      <Ellipse cx="31" cy="56" rx="20" ry="4" fill={c.shadow} opacity={0.2} />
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
        stroke={lit ? c.lip : c.coldLip}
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
