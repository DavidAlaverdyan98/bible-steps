import { Circle, Ellipse, Path, Rect, Text as SvgText } from 'react-native-svg';

import { heroColors as c } from '../tokens';
import type { LampColors, LampPattern } from './lampStyles';
import type { HeroMood } from './moods';
import { Pattern } from './patterns';

/* The App lamp's parts, ported from the <g id="…"> groups of docs/hero/*.svg with the same
   coordinates (viewBox -10 0 220 215), so they line up between moods. Each part is drawn in its own
   layer so it can move on its own (HeroFigure). Never sad: "oops" is surprised. The body, arms,
   handle, brows and collar take the lamp style's colours (`look`); nothing else does (D92). */

const round = { strokeLinecap: 'round', fill: 'none' } as const;

export function Shadow({ color, opacity }: { color: string; opacity: number }) {
  return <Ellipse cx={100} cy={206} rx={56} ry={7} fill={color} opacity={opacity} />;
}

/** handle, body (edge, face, highlight), the style's pattern and collar: the same in every mood. */
export function Lamp({ look, pattern }: { look: LampColors; pattern: LampPattern }) {
  return (
    <>
      <Path d="M158 150 C180 146 182 178 158 178" stroke={look.edge} strokeWidth={10} {...round} />
      <Rect x={40} y={104} width={120} height={98} rx={44} fill={look.edge} />
      <Rect x={40} y={96} width={120} height={96} rx={44} fill={look.body} />
      <Path d="M62 110 C70 104 80 102 90 102" stroke={look.highlight} strokeWidth={7} {...round} />
      <Pattern pattern={pattern} />
      <Rect x={76} y={86} width={48} height={16} rx={8} fill={look.collar} />
      <Rect x={76} y={94} width={48} height={8} rx={4} fill={look.collarShade} />
    </>
  );
}

export function FlameDrops({ paths }: { paths: readonly [string, string, string] }) {
  return (
    <>
      <Path d={paths[0]} fill={c.flameOuter} />
      <Path d={paths[1]} fill={c.flameMiddle} />
      <Path d={paths[2]} fill={c.flameCore} />
    </>
  );
}

/** Moods with open eyes; cheer and sleepy close theirs (and never blink). */
export function hasOpenEyes(mood: HeroMood): boolean {
  return mood !== 'cheer' && mood !== 'sleepy';
}

export function EyeWhites() {
  return (
    <>
      <Ellipse cx={80} cy={136} rx={13} ry={15} fill={c.eye} />
      <Ellipse cx={120} cy={136} rx={13} ry={15} fill={c.eye} />
    </>
  );
}

/** Where the pupils look: [dx, dy] from the idle pupil at (82, 139) / (122, 139). */
const LOOK: Partial<Record<HeroMood, [number, number]>> = {
  oops: [-3, -2],
  thinking: [-4, -5],
  reading: [0, 4],
};

export function Pupils({ mood }: { mood: HeroMood }) {
  const [dx, dy] = LOOK[mood] ?? [0, 0];
  return (
    <>
      <Circle cx={82 + dx} cy={139 + dy} r={7.5} fill={c.ink} />
      <Circle cx={85 + dx} cy={135 + dy} r={2.6} fill={c.eye} />
      <Circle cx={122 + dx} cy={139 + dy} r={7.5} fill={c.ink} />
      <Circle cx={125 + dx} cy={135 + dy} r={2.6} fill={c.eye} />
    </>
  );
}

const grin = (y: number) => (
  <>
    <Path d={`M85 ${y} Q100 ${y + 24} 115 ${y} Z`} fill={c.ink} />
    <Path
      d={`M92 ${y + 11} Q100 ${y + 6} 108 ${y + 11} Q100 ${y + 17} 92 ${y + 11}Z`}
      fill={c.tongue}
    />
  </>
);

/** Brows, closed eyes and the mouth: the parts of the face that don't blink. */
export function FaceLines({ mood, look }: { mood: HeroMood; look: LampColors }) {
  const brows =
    mood === 'oops' ? (
      <>
        <Path d="M68 117 L89 111" stroke={look.brow} strokeWidth={5} strokeLinecap="round" />
        <Path d="M132 117 L111 111" stroke={look.brow} strokeWidth={5} strokeLinecap="round" />
      </>
    ) : hasOpenEyes(mood) ? (
      <>
        <Path d="M69 115 Q80 109 90 114" stroke={look.brow} strokeWidth={5} {...round} />
        <Path d="M131 115 Q120 109 110 114" stroke={look.brow} strokeWidth={5} {...round} />
      </>
    ) : null;
  const closedEyes =
    mood === 'cheer' ? (
      <>
        <Path d="M69 140 Q80 124 91 140" stroke={c.ink} strokeWidth={5} {...round} />
        <Path d="M109 140 Q120 124 131 140" stroke={c.ink} strokeWidth={5} {...round} />
      </>
    ) : mood === 'sleepy' ? (
      <>
        <Path d="M70 138 Q80 145 90 138" stroke={c.ink} strokeWidth={4.5} {...round} />
        <Path d="M110 138 Q120 145 130 138" stroke={c.ink} strokeWidth={4.5} {...round} />
      </>
    ) : null;
  const mouth = (() => {
    switch (mood) {
      case 'wave':
      case 'happy':
        return grin(158);
      case 'cheer':
        return grin(160);
      case 'oops':
        return <Ellipse cx={100} cy={166} rx={6} ry={7.5} fill={c.ink} />;
      case 'thinking':
        return <Path d="M92 164 Q100 161 110 165" stroke={c.ink} strokeWidth={4.5} {...round} />;
      case 'reading':
        return <Path d="M93 162 Q100 168 107 162" stroke={c.ink} strokeWidth={4} {...round} />;
      case 'sleepy':
        return <Path d="M94 166 Q100 170 106 166" stroke={c.ink} strokeWidth={4} {...round} />;
      case 'idle':
        return <Path d="M89 162 Q100 173 111 162" stroke={c.ink} strokeWidth={4.5} {...round} />;
    }
  })();
  return (
    <>
      {brows}
      {closedEyes}
      {mouth}
    </>
  );
}

const arm = (d: string, color: string) => <Path d={d} stroke={color} strokeWidth={15} {...round} />;

/** Behind the body: the waving arm is drawn on its own (it swings). */
export function ArmsBack({ mood, look }: { mood: HeroMood; look: LampColors }) {
  switch (mood) {
    case 'cheer':
      return (
        <>
          {arm('M48 142 Q24 120 30 92', look.body)}
          {arm('M152 142 Q176 114 170 90', look.body)}
        </>
      );
    case 'oops':
      return arm('M42 158 Q22 132 48 108', look.body);
    default:
      return null;
  }
}

/** wave's right arm, which swings around the shoulder at (152, 140). */
export function WaveArm({ look }: { look: LampColors }) {
  return arm('M152 140 Q182 118 176 86', look.body);
}

export function ArmsFront({ mood, look }: { mood: HeroMood; look: LampColors }) {
  switch (mood) {
    case 'thinking':
      return arm('M152 176 Q134 184 118 172', look.edge);
    case 'reading':
      return (
        <>
          {arm('M50 162 Q58 180 70 182', look.edge)}
          {arm('M150 162 Q142 180 130 182', look.edge)}
        </>
      );
    default:
      return null;
  }
}

export function Book() {
  return (
    <>
      <Path
        d="M100 172 Q82 164 62 168 L62 198 Q82 194 100 202 Z"
        fill={c.paper}
        stroke={c.goldDark}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <Path
        d="M100 172 Q118 164 138 168 L138 198 Q118 194 100 202 Z"
        fill={c.paper}
        stroke={c.goldDark}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <Path
        d="M70 178 Q82 175 94 179 M70 185 Q82 182 94 186 M106 179 Q118 175 130 178 M106 186 Q118 182 130 185"
        stroke={c.paperLines}
        strokeWidth={2}
        fill="none"
      />
    </>
  );
}

const sparkle = (x: number, y: number, r: number) =>
  `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`;

export function Sparkles() {
  return (
    <>
      <Path d={sparkle(58, 41.6, 7)} fill={c.gold} />
      <Path d={sparkle(140, 19.6, 9)} fill={c.gold} />
      <Path d={sparkle(146, 68, 5)} fill={c.gold} />
    </>
  );
}

/** thinking's dots, smallest first: they appear one by one. */
export const THOUGHT_DOTS = [
  { cx: 50, cy: 82, r: 4 },
  { cx: 40, cy: 66, r: 6 },
  { cx: 30, cy: 46, r: 9 },
] as const;

export function ThoughtDot({ index, look }: { index: 0 | 1 | 2; look: LampColors }) {
  const dot = THOUGHT_DOTS[index];
  return <Circle cx={dot.cx} cy={dot.cy} r={dot.r} fill={look.accent} opacity={0.8} />;
}

export function WaveLines({ look }: { look: LampColors }) {
  return (
    <Path
      d="M168 70 Q176 64 184 70 M172 58 Q182 52 190 60"
      stroke={look.accent}
      strokeWidth={3}
      {...round}
    />
  );
}

export function Zzz({ look }: { look: LampColors }) {
  return (
    <>
      <SvgText x={160} y={96} fontWeight="900" fontSize={20} fill={look.zzz}>
        z
      </SvgText>
      <SvgText x={174} y={80} fontWeight="900" fontSize={14} fill={look.zzz}>
        z
      </SvgText>
    </>
  );
}
