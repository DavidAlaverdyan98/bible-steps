import type { Lang } from '@/domain/languages.ts';

import { lampStyleColors as c } from '../tokens';

/**
 * The lamp styles (D92): the hero's original look and the supporter lamps, one entry each. To add a
 * lamp, add its colours to `lampStyleColors` in tokens.ts and one entry here; reuse a pattern, or
 * draw a new one in patterns.tsx. Names are in both languages here so a lamp is one entry.
 */

/** Body, rim, arms, handle, brows and collar. The flame, eyes, sparkles and book never change. */
export type LampColors = {
  body: string;
  edge: string;
  highlight: string;
  brow: string;
  collar: string;
  collarShade: string;
  /** Thought dots and wave lines. */
  accent: string;
  /** sleepy's z's. */
  zzz: string;
};

/** What a style draws on or around the body, with its colours (docs/sketches/support/). */
export type LampPattern =
  | { kind: 'plain' }
  | { kind: 'seeds'; seed: string; crown: string }
  | { kind: 'cheeksAndLeaf'; cheek: string; leaf: string; leafVein: string }
  | { kind: 'waves'; water: string; foam: string }
  | { kind: 'carving'; line: string; dot: string }
  | { kind: 'stars'; star: string; starWhite: string }
  | { kind: 'olive'; leaf: string };

export type LampStyle = {
  id: string;
  /** In every app language (D99). */
  name: Record<Lang, string>;
  colors: LampColors;
  pattern: LampPattern;
};

export const LAMP_STYLES = [
  {
    id: 'original',
    name: { en: 'Original', hy: 'Սկզբնական', ru: 'Классический' },
    colors: c.original,
    pattern: { kind: 'plain' },
  },
  {
    id: 'pomegranate',
    name: { en: 'Pomegranate', hy: 'Նուռ', ru: 'Гранат' },
    colors: c.pomegranate,
    pattern: { kind: 'seeds', seed: c.pomegranate.seed, crown: c.pomegranate.crown },
  },
  {
    id: 'apricot',
    name: { en: 'Apricot', hy: 'Ծիրան', ru: 'Абрикос' },
    colors: c.apricot,
    pattern: {
      kind: 'cheeksAndLeaf',
      cheek: c.apricot.cheek,
      leaf: c.apricot.leaf,
      leafVein: c.apricot.leafVein,
    },
  },
  {
    id: 'sevan',
    name: { en: 'Lake Sevan', hy: 'Սևանա լիճ', ru: 'Озеро Севан' },
    colors: c.sevan,
    pattern: { kind: 'waves', water: c.sevan.water, foam: c.sevan.foam },
  },
  {
    id: 'stone',
    name: { en: 'Carved stone', hy: 'Քանդակազարդ քար', ru: 'Резной камень' },
    colors: c.stone,
    pattern: { kind: 'carving', line: c.stone.edge, dot: c.stone.highlight },
  },
  {
    id: 'stars',
    name: { en: 'Starry night', hy: 'Աստղազարդ գիշեր', ru: 'Звёздная ночь' },
    colors: c.stars,
    pattern: { kind: 'stars', star: c.stars.star, starWhite: c.stars.starWhite },
  },
  {
    id: 'olive',
    name: { en: 'Olive branch', hy: 'Ձիթենու ճյուղ', ru: 'Масличная ветвь' },
    colors: c.olive,
    pattern: { kind: 'olive', leaf: c.olive.leaf },
  },
] as const satisfies readonly LampStyle[];

export type LampStyleId = (typeof LAMP_STYLES)[number]['id'];

export const DEFAULT_LAMP_STYLE: LampStyleId = 'original';

const byId = new Map<string, LampStyle>(LAMP_STYLES.map((style) => [style.id, style]));

export function lampStyle(id: LampStyleId): LampStyle {
  return byId.get(id) ?? LAMP_STYLES[0];
}
