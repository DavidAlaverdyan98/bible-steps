import Animated, { type SharedValue, useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { useTheme } from '../theme';
import type { HeroMood } from './moods';

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

/* The placeholder hero: a small clay oil lamp with a face, drawn on a 100 × 100 grid. Its flame
   is drawn separately (Flame) so it can flicker on its own. Never sad: "oops" is surprised. */

type Eyes = 'open' | 'up' | 'down' | 'closed';
type Mouth = 'smile' | 'grin' | 'open' | 'o' | 'flat';

const faces: Record<HeroMood, { eyes: Eyes; mouth: Mouth; arms: 'down' | 'wave' | 'up' }> = {
  idle: { eyes: 'open', mouth: 'smile', arms: 'down' },
  wave: { eyes: 'open', mouth: 'grin', arms: 'wave' },
  happy: { eyes: 'open', mouth: 'grin', arms: 'down' },
  cheer: { eyes: 'closed', mouth: 'open', arms: 'up' },
  oops: { eyes: 'open', mouth: 'o', arms: 'down' },
  thinking: { eyes: 'up', mouth: 'flat', arms: 'down' },
  reading: { eyes: 'down', mouth: 'smile', arms: 'down' },
  sleepy: { eyes: 'closed', mouth: 'flat', arms: 'down' },
};

const mouths: Record<Mouth, string> = {
  smile: 'M43 73 Q50 78 57 73',
  grin: 'M41 71 Q50 81 59 71 Z',
  open: 'M41 70 Q50 84 59 70 Z',
  o: 'M50 70 m-3.5 0 a3.5 4 0 1 0 7 0 a3.5 4 0 1 0 -7 0',
  flat: 'M45 74 L55 74',
};

const arms = {
  down: { left: 'M17 66 Q9 70 11 78', right: 'M83 66 Q91 70 89 78' },
  wave: { left: 'M17 66 Q9 70 11 78', right: 'M83 64 Q93 56 92 46' },
  up: { left: 'M17 64 Q7 56 8 46', right: 'M83 64 Q93 56 92 46' },
} as const;

export function LampBody({ mood, blink }: { mood: HeroMood; blink: SharedValue<number> }) {
  const { colors } = useTheme();
  const face = faces[mood];
  const eyeShift = face.eyes === 'up' ? -3 : face.eyes === 'down' ? 3 : 0;
  const eyeProps = useAnimatedProps(() => ({ ry: 4.5 * (1 - blink.get()) + 0.5 }));
  const mouthFilled = face.mouth === 'grin' || face.mouth === 'open';

  return (
    <Svg viewBox="0 0 100 100" width="100%" height="100%">
      {/* arms */}
      <G stroke={colors.heroBodyEdge} strokeWidth={5} strokeLinecap="round" fill="none">
        <Path d={arms[face.arms].left} />
        <Path d={arms[face.arms].right} />
      </G>
      {/* foot and body with its 3D edge */}
      <Ellipse cx={50} cy={91} rx={18} ry={5} fill={colors.heroBodyEdge} />
      <Ellipse cx={50} cy={68} rx={35} ry={23} fill={colors.heroBodyEdge} />
      <Ellipse cx={50} cy={65} rx={35} ry={22} fill={colors.heroBody} />
      {/* neck that holds the flame */}
      <Rect x={41} y={38} width={18} height={9} rx={4} fill={colors.heroBodyEdge} />
      {/* cheeks */}
      <Circle cx={31} cy={70} r={4} fill={colors.heroCheek} opacity={0.7} />
      <Circle cx={69} cy={70} r={4} fill={colors.heroCheek} opacity={0.7} />
      {/* eyes */}
      {face.eyes === 'closed' ? (
        <G stroke={colors.heroFace} strokeWidth={2.5} strokeLinecap="round" fill="none">
          <Path d="M35 61 Q39 65 43 61" />
          <Path d="M57 61 Q61 65 65 61" />
        </G>
      ) : (
        <G fill={colors.heroFace}>
          <AnimatedEllipse cx={39} cy={61 + eyeShift} rx={4} animatedProps={eyeProps} />
          <AnimatedEllipse cx={61} cy={61 + eyeShift} rx={4} animatedProps={eyeProps} />
        </G>
      )}
      {/* mouth */}
      <Path
        d={mouths[face.mouth]}
        stroke={colors.heroFace}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={mouthFilled || face.mouth === 'o' ? colors.heroFace : 'none'}
      />
      {/* reading: a plain open book held in front */}
      {mood === 'reading' && (
        <G>
          <Path
            d="M30 80 L50 84 L70 80 L70 92 L50 96 L30 92 Z"
            fill={colors.surface}
            stroke={colors.heroBodyEdge}
            strokeWidth={2}
          />
          <Path d="M50 84 L50 96" stroke={colors.heroBodyEdge} strokeWidth={2} />
        </G>
      )}
    </Svg>
  );
}

/** The lamp's flame (the streak's colours), drawn in its own box above the neck. */
export function Flame({ small }: { small: boolean }) {
  const { colors } = useTheme();
  return (
    <Svg viewBox="0 0 40 50" width="100%" height="100%">
      <G transform={small ? 'translate(10 18) scale(0.5)' : undefined}>
        <Path
          d="M20 2 C30 16 36 26 33 36 C30 46 10 46 7 36 C4 26 12 18 20 2 Z"
          fill={colors.streak}
        />
        <Path
          d="M20 18 C25 26 28 31 26 37 C24 43 16 43 14 37 C12 31 16 26 20 18 Z"
          fill={colors.gold}
        />
      </G>
    </Svg>
  );
}
