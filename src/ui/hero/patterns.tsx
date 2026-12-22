import { Circle, Ellipse, Path } from 'react-native-svg';

import type { LampPattern } from './lampStyles';

/* The lamp styles' patterns, ported from docs/sketches/support/lamp-*.svg with the same coordinates
   (viewBox -10 0 220 215). They are drawn where the SVGs draw them: over the body and its highlight,
   under the collar and the flame (the pomegranate's crown and the apricot's leaf too). */

const drop = (x: number, y: number) =>
  `M${x} ${y} C${x + 6} ${y + 6} ${x + 5} ${y + 13} ${x} ${y + 13} C${x - 5} ${y + 13} ${x - 6} ${y + 6} ${x} ${y}Z`;

const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r}Z`;

const almond = (x: number, y: number) =>
  `M${x} ${y} Q${x + 7} ${y - 8} ${x + 14} ${y} Q${x + 7} ${y + 8} ${x} ${y}Z`;

/** Olive leaves: [x, y, angle, length, half-width]. */
const OLIVE_LEAVES = [
  [49, 150, -60, 15, 5],
  [51, 160, -25, 13, 5],
  [56, 171, 200, 11, 4.5],
  [62, 176, -55, 14, 5],
  [74, 184, -40, 13, 5],
  [151, 150, 240, 15, 5],
  [149, 160, 205, 13, 5],
  [144, 171, -20, 11, 4.5],
  [138, 176, 235, 14, 5],
  [126, 184, 220, 13, 5],
] as const;

const leaf = (length: number, half: number) =>
  `M0 0 Q${length / 2} ${-half} ${length} 0 Q${length / 2} ${half} 0 0Z`;

export function Pattern({ pattern }: { pattern: LampPattern }) {
  switch (pattern.kind) {
    case 'plain':
      return null;
    case 'seeds':
      return (
        <>
          {[
            [70, 173],
            [85, 177],
            [100, 178],
            [115, 177],
            [130, 173],
          ].map(([x = 0, y = 0]) => (
            <Path key={x} d={drop(x, y)} fill={pattern.seed} />
          ))}
          <Path
            d="M72 100 L66 74 L82 84 L91 70 L100 84 L109 70 L118 84 L134 74 L128 100Z"
            fill={pattern.crown}
            stroke={pattern.crown}
            strokeWidth={4}
            strokeLinejoin="round"
          />
        </>
      );
    case 'cheeksAndLeaf':
      return (
        <>
          <Ellipse cx={59} cy={158} rx={10} ry={7} fill={pattern.cheek} opacity={0.5} />
          <Ellipse cx={141} cy={158} rx={10} ry={7} fill={pattern.cheek} opacity={0.5} />
          <Path d="M126 97 C142 74 166 78 172 86 C160 102 140 106 126 97Z" fill={pattern.leaf} />
          <Path
            d="M130 96 Q150 88 166 87"
            stroke={pattern.leafVein}
            strokeWidth={2.5}
            fill="none"
            strokeLinecap="round"
          />
        </>
      );
    case 'waves': {
      const crest = 'M45.5 169 Q56 162 66 170 T88 177 T112 177 T134 170 T154.5 169';
      return (
        <>
          <Path
            d={`${crest} A44 44 0 0 1 116 192 L84 192 A44 44 0 0 1 45.5 169Z`}
            fill={pattern.water}
          />
          <Path d={crest} stroke={pattern.foam} strokeWidth={4} fill="none" strokeLinecap="round" />
        </>
      );
    }
    case 'carving':
      return (
        <>
          {[53, 147].map((x) => (
            <Path
              key={x}
              d={`M${x} 134V159M${x - 8} 143H${x + 8}`}
              stroke={pattern.line}
              strokeWidth={4.5}
              strokeLinecap="round"
              fill="none"
            />
          ))}
          {[53, 147].map((x) => (
            <Circle key={`dot${x}`} cx={x} cy={143} r={1.8} fill={pattern.dot} />
          ))}
          {[65, 79, 93, 107, 121].map((x) => (
            <Path
              key={`knot${x}`}
              d={almond(x, 183)}
              stroke={pattern.line}
              strokeWidth={3}
              fill="none"
            />
          ))}
        </>
      );
    case 'stars':
      return (
        <>
          <Path d={star(54, 132, 8)} fill={pattern.star} />
          <Path d={star(147, 128, 6)} fill={pattern.star} />
          <Path d={star(52, 158, 5)} fill={pattern.starWhite} />
          <Path d={star(149, 156, 8)} fill={pattern.star} />
          <Path d={star(74, 182, 6)} fill={pattern.starWhite} />
          <Path d={star(100, 184, 6)} fill={pattern.star} />
          <Path d={star(127, 181, 5)} fill={pattern.starWhite} />
        </>
      );
    case 'olive':
      return (
        <>
          {['M92 187 C70 187 52 172 48 146', 'M108 187 C130 187 148 172 152 146'].map((d) => (
            <Path
              key={d}
              d={d}
              stroke={pattern.leaf}
              strokeWidth={3}
              fill="none"
              strokeLinecap="round"
            />
          ))}
          {OLIVE_LEAVES.map(([x, y, angle, length, half]) => (
            <Path
              key={`${x},${y}`}
              d={leaf(length, half)}
              transform={`translate(${x} ${y}) rotate(${angle})`}
              fill={pattern.leaf}
            />
          ))}
        </>
      );
  }
}
