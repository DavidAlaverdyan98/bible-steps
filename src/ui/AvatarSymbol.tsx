import { Circle, G, Path } from 'react-native-svg';

import type { AvatarId } from '@/domain/avatars.ts';

import { avatarColors as ink } from './tokens';

// These keys are permanent profile IDs. Change the art and labels together, never the stored ID.
export const avatarBackground: Record<AvatarId, string> = {
  sunrise: ink.sky,
  hills: ink.teal,
  waves: ink.sea,
  star: ink.night,
  leaf: ink.forest,
  compass: ink.sea,
  arch: ink.wine,
  diamond: ink.plum,
  rings: ink.teal,
  stripes: ink.rust,
  mosaic: ink.sky,
  petals: ink.plum,
  horizon: ink.night,
  prism: ink.rust,
  moon: ink.forest,
  clouds: ink.wine,
};

/** Silhouettes on a 64-unit disc, including small cutouts that stay clear at friend-list size. */
export function AvatarSymbol({ id }: { id: AvatarId }) {
  const ground = avatarBackground[id];
  switch (id) {
    case 'sunrise': // Dove
      return (
        <>
          <Path fill={ink.mist} d="M31 33Q20 20 27 10L41 31Z" />
          <Path
            fill={ink.white}
            d="M9 42L22 36Q14 29 13 16Q29 19 35 32L40 26A7 7 0 0 1 53 30L48 34Q42 50 24 43L14 50L15 45Z"
          />
          <Path fill={ink.gold} d="M51 27L58 31L50 33Z" />
          <Circle cx={46} cy={29} r={1.6} fill={ground} />
          <Path d="M19 28Q24 34 31 35" fill="none" stroke={ink.mist} strokeWidth={3} />
        </>
      );
    case 'hills': // Mount Ararat
      return (
        <>
          <Circle cx={42} cy={21} r={8} fill={ink.gold} />
          <Path fill={ink.mist} d="M6 44L18 25L32 44ZM16 44L33 15L57 44Z" />
          <Path
            fill={ink.white}
            d="M14 32L18 25L24 33L18 31ZM23 32L33 15L47 32L37 28L32 33L29 28Z"
          />
          <Path fill={ink.white} d="M11 47Q29 44 53 47Q32 55 11 47Z" />
        </>
      );
    case 'waves': // Ichthys
      return (
        <Path d="M53 19Q31 45 11 32Q31 14 53 45" fill="none" stroke={ink.white} strokeWidth={5} />
      );
    case 'star':
      return (
        <>
          <Path fill={ink.gold} d="M15 14L32 24L49 14L39 30L49 45L32 36L15 45L25 30Z" />
          <Path fill={ink.white} d="M32 6L37 24L56 29L37 34L32 58L27 34L8 29L27 24Z" />
          <Circle cx={32} cy={29} r={4} fill={ink.gold} />
        </>
      );
    case 'leaf':
      return (
        <>
          <Path d="M16 51Q33 39 43 21" stroke={ink.gold} strokeWidth={3} fill="none" />
          <Path
            d="M22 45Q10 40 15 27Q25 32 22 45M30 36Q19 30 25 17Q35 24 30 36M36 27Q37 13 51 11Q50 25 36 27M33 36Q42 24 54 31Q47 41 33 36M23 46Q35 38 44 47Q35 54 23 46"
            fill={ink.white}
          />
        </>
      );
    case 'compass':
      return (
        <G fill="none" stroke={ink.white} strokeWidth={4.5}>
          <Circle cx={32} cy={17} r={6} />
          <Path d="M32 24V51M21 29H43M13 37Q15 48 32 52Q49 48 51 37M12 42L13 35L20 38M44 38L51 35L52 42" />
        </G>
      );
    case 'arch': // Open Bible
      return (
        <>
          <Path fill={ink.gold} d="M9 21H55V48Q44 45 32 51Q20 45 9 48Z" />
          <Path
            fill={ink.white}
            stroke={ground}
            strokeWidth={2}
            d="M32 21Q24 15 11 16V42Q24 41 32 46Q40 41 53 42V16Q40 15 32 21ZM32 21V46"
          />
          <Path fill="none" stroke={ground} strokeWidth={3} d="M22 23V36M17 28H27" />
        </>
      );
    case 'diamond':
      return (
        <>
          <Path fill={ink.gold} d="M30 23Q28 14 34 9L38 12L34 18Q42 10 52 18Q46 27 33 21Z" />
          {[
            [21, 28],
            [32, 28],
            [43, 28],
            [26.5, 38],
            [37.5, 38],
            [32, 48],
          ].map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={5} fill={i % 3 === 1 ? ink.mist : ink.white} />
          ))}
        </>
      );
    case 'rings': // Lamb
      return (
        <>
          <Path d="M21 40V49M36 40V49" stroke={ink.gold} strokeWidth={5} />
          <Path
            fill={ink.white}
            d="M16 28C15 20 23 17 28 20C33 14 42 18 42 26C50 33 43 45 36 43Q29 48 23 43C14 45 8 33 16 28Z"
          />
          <Path
            fill={ink.mist}
            stroke={ground}
            strokeWidth={2}
            d="M37 26Q39 18 47 22L53 31Q53 38 46 38Q39 38 37 26Z"
          />
          <Path fill={ink.gold} d="M41 23Q31 18 31 29Q39 31 41 23Z" />
          <Circle cx={46} cy={28} r={1.7} fill={ground} />
        </>
      );
    case 'stripes': // Wheat
      return (
        <>
          <Path d="M32 39V53" stroke={ink.white} strokeWidth={3} />
          <Path d="M32 8Q22 18 32 24Q42 18 32 8" fill={ink.gold} />
          {[0, 10, 20].map((y) => (
            <Path
              key={y}
              fill={y === 10 ? ink.white : ink.gold}
              transform={`translate(0 ${y})`}
              d="M30 28Q18 28 18 16Q30 17 30 28M34 28Q46 28 46 16Q34 17 34 28"
            />
          ))}
        </>
      );
    case 'mosaic':
      return (
        <>
          <Path fill={ink.gold} d="M11 30C11 10 47 8 51 27Q52 33 44 33H16Q11 33 11 30Z" />
          <Path
            stroke={ground}
            fill="none"
            strokeWidth={3}
            d="M23 16L19 24M34 14L30 23M44 17L40 25"
          />
          <Path fill={ink.white} d="M13 43Q25 30 43 41L52 35L50 43L52 51L43 45Q25 56 13 43Z" />
          <Circle cx={22} cy={42} r={1.7} fill={ground} />
        </>
      );
    case 'petals':
      return (
        <>
          <Path fill={ink.gold} d="M31 54L30 38L34 37L34 46Q40 37 50 39Q46 49 34 50L34 54Z" />
          <Path fill={ink.mist} d="M32 42Q10 42 10 21Q26 21 32 42Q38 21 54 21Q54 42 32 42" />
          <Path fill={ink.white} d="M32 42Q15 29 32 9Q49 29 32 42" />
          <Path stroke={ink.gold} strokeWidth={3} d="M32 39V24M32 39L24 30M32 39L40 30" />
        </>
      );
    case 'horizon':
      return (
        <>
          <Path fill="none" stroke={ink.gold} strokeWidth={4} d="M23 31C5 18 6 43 24 41" />
          <Path fill={ink.gold} d="M18 29H39L53 23L46 38Q42 46 32 46Q17 46 18 29Z" />
          <Path fill={ink.white} d="M48 24Q38 20 47 8Q58 18 48 24M22 46H41L45 51H18Z" />
          <Path stroke={ground} strokeWidth={3} d="M22 34H40" />
        </>
      );
    case 'prism':
      return (
        <>
          <Path fill={ink.white} d="M20 13H43Q49 13 49 20V46H21V21H13Q12 13 20 13Z" />
          <Path
            fill={ink.gold}
            stroke={ground}
            strokeWidth={2}
            d="M13 21Q12 13 18 13Q23 13 23 21ZM12 41H40Q39 51 47 51H21Q12 51 12 41Z"
          />
          <Path stroke={ground} strokeWidth={3} d="M29 23H41M29 29H41M29 35H36" />
        </>
      );
    case 'moon':
      return (
        <G rotation={24} origin="32,32">
          <Path
            d="M36 52V21C36 8 19 8 19 20Q19 27 25 27"
            fill="none"
            stroke={ink.gold}
            strokeWidth={6}
          />
          <Path d="M31 32H41M31 38H41" stroke={ink.white} strokeWidth={3} />
        </G>
      );
    case 'clouds':
      return (
        <>
          <Path d="M26 23L22 12L29 15L32 8L36 15L43 12L38 23Z" fill={ink.gold} />
          <Circle cx={32} cy={36} r={17} fill={ink.white} />
          <Path fill={ink.mist} d="M32 52Q40 34 32 20Q49 22 49 36Q49 50 32 52Z" />
          {[
            [27, 29],
            [37, 29],
            [22, 36],
            [32, 36],
            [42, 36],
            [27, 43],
            [37, 43],
          ].map(([x, y], i) => (
            <Circle key={i} cx={x} cy={y} r={3.2} fill={ground} />
          ))}
        </>
      );
  }
}
