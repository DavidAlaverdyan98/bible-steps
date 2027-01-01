/* Every colour, size and timing of the app (docs/design.md, D28, D29). Nothing else in the app
   writes a raw hex value or a magic size. */

export type ColorScheme = 'light' | 'dark';

const light = {
  // Brand and status
  sheetAction: '#166AB6',
  warmSoft: '#FFF8E8',
  warmText: '#914900',
  primary: '#1C7ED6',
  primaryEdge: '#1864AB',
  onPrimary: '#FFFFFF',
  primarySoft: '#E7F5FF',
  primaryText: '#1971C2',
  success: '#2F9E44',
  successEdge: '#237A33',
  onSuccess: '#FFFFFF',
  successSoft: '#EBFBEE',
  correctAction: '#238337',
  correctEdge: '#195F27',
  acknowledge: '#C34A00',
  acknowledgeEdge: '#983200',
  onAcknowledge: '#FFFFFF',
  answerBox: '#FFFFFF',
  answerBorder: '#FFBDBD',
  correctBorder: '#95E9A3',
  successText: '#237A33',
  error: '#E03131',
  errorEdge: '#B02525',
  onError: '#FFFFFF',
  errorSoft: '#FFF0F0',
  errorText: '#C92A2A',
  streak: '#FF922B',
  streakText: '#B25400',
  gold: '#FAB005',
  /** Text and icons on `gold` ("dark text on it", docs/design.md). */
  onGold: '#1D2433',
  /** D92: the Support button on Me: the original lamp's collar gold, with a 3D edge and dark text. */
  supportAction: '#FAB005',
  supportActionEdge: '#B77D00',
  onSupportAction: '#1D2433',
  // Neutrals
  background: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#F3F6FC',
  border: '#E1E6EF',
  edge: '#CBD3E1',
  locked: '#E1E6EF',
  text: '#1D2433',
  textMuted: '#5A6275',
  /** The light stripe on a progress fill. */
  shine: 'rgba(255, 255, 255, 0.35)',
  /** Dims the screen behind a sheet. */
  scrim: 'rgba(15, 20, 32, 0.45)',
} as const;

export type Colors = { [K in keyof typeof light]: string };

const dark: Colors = {
  sheetAction: '#4DABF7',
  warmSoft: '#362919',
  warmText: '#FFD078',
  primary: '#4DABF7',
  primaryEdge: '#1C7ED6',
  onPrimary: '#0B1F33',
  primarySoft: '#16304A',
  primaryText: '#74C0FC',
  success: '#51CF66',
  successEdge: '#2F9E44',
  onSuccess: '#0B2A12',
  successSoft: '#16301F',
  correctAction: '#51CF66',
  correctEdge: '#2F9E44',
  acknowledge: '#FF8524',
  acknowledgeEdge: '#C34A00',
  onAcknowledge: '#321600',
  answerBox: '#432529',
  answerBorder: '#E03131',
  correctBorder: '#2F9E44',
  successText: '#69DB7C',
  error: '#FF6B6B',
  errorEdge: '#E03131',
  onError: '#2A0B0B',
  errorSoft: '#3A1A1D',
  errorText: '#FF8787',
  streak: '#FFA94D',
  streakText: '#FFA94D',
  gold: '#FFD43B',
  onGold: '#1D2433',
  supportAction: '#FAB005',
  supportActionEdge: '#A06C00',
  onSupportAction: '#1D2433',
  background: '#0F1420',
  surface: '#182031',
  surfaceAlt: '#1F2940',
  border: '#2B3650',
  edge: '#3A4766',
  locked: '#2B3650',
  text: '#EEF2FA',
  textMuted: '#A7B0C3',
  shine: 'rgba(255, 255, 255, 0.3)',
  scrim: 'rgba(0, 0, 0, 0.6)',
};

export const colors: Record<ColorScheme, Colors> = { light, dark };

/** D83: fixed artwork colours so the same avatar is recognisable in either theme. */
export const avatarColors = {
  sky: '#166BB2',
  teal: '#097573',
  sea: '#3155BB',
  night: '#34357E',
  forest: '#22734B',
  wine: '#AA2850',
  plum: '#763DA5',
  rust: '#9A461A',
  white: '#FFFFFF',
  gold: '#FFDA75',
  mist: '#BDEBFF',
} as const;

/**
 * D98: People of the Bible logos. Day: warm brown ink on cream; night: lamp-gold ink on navy.
 * Fixed artwork colours per theme; `ink` on `tile` is above 3:1 in both (meaningful graphics).
 */
export const personIconColors = {
  light: {
    tile: '#FFF4DB',
    ink: '#5B3A1A',
    paper: '#FFFFFF',
    accent: '#E8A13A',
    water: '#339AF0',
    leaf: '#2F9E44',
    flame: '#E8590C',
    shadow: '#5B3A1A',
  },
  dark: {
    tile: '#26304A',
    ink: '#FFE3A1',
    paper: '#34405F',
    accent: '#FFA94D',
    water: '#74C0FC',
    leaf: '#69DB7C',
    flame: '#FF6B6B',
    shadow: '#0F1420',
  },
} as const;

/** One colour per course: stones, banner, catalog card. A new course adds a row first. */
export type CourseColor = {
  fill: string;
  edge: string;
  label: string;
  action: string;
  actionEdge: string;
};
export type CourseColorId = 'simple-bible' | 'deeper-bible' | 'apologetics';

export const courseColors: Record<ColorScheme, Record<CourseColorId, CourseColor>> = {
  light: {
    'simple-bible': {
      fill: '#2F9E44',
      edge: '#237A33',
      label: '#FFFFFF',
      action: '#237A33',
      actionEdge: '#195F27',
    },
    'deeper-bible': {
      fill: '#4C6EF5',
      edge: '#3B5BDB',
      label: '#FFFFFF',
      action: '#3B5BDB',
      actionEdge: '#2D45B2',
    },
    apologetics: {
      fill: '#AE3EC9',
      edge: '#9C36B5',
      label: '#FFFFFF',
      action: '#9C36B5',
      actionEdge: '#792893',
    },
  },
  dark: {
    'simple-bible': {
      fill: '#51CF66',
      edge: '#2F9E44',
      label: '#0B2A12',
      action: '#51CF66',
      actionEdge: '#2F9E44',
    },
    'deeper-bible': {
      fill: '#748FFC',
      edge: '#4C6EF5',
      label: '#0F1420',
      action: '#91A7FF',
      actionEdge: '#4C6EF5',
    },
    apologetics: {
      fill: '#DA77F2',
      edge: '#AE3EC9',
      label: '#0F1420',
      action: '#DA77F2',
      actionEdge: '#AE3EC9',
    },
  },
};

/** Noto Sans Armenian (D28), one family name per weight (Android ignores fontWeight on custom fonts). */
export const fontFamily = {
  400: 'NotoSansArmenian_400Regular',
  600: 'NotoSansArmenian_600SemiBold',
  700: 'NotoSansArmenian_700Bold',
  800: 'NotoSansArmenian_800ExtraBold',
  900: 'NotoSansArmenian_900Black',
} as const;
export type FontWeight = keyof typeof fontFamily;

/**
 * D99: Noto Sans for Cyrillic letters, cut to Latin and Cyrillic (assets/fonts/noto-sans, OFL), one
 * family per weight. src/ui/Text picks it by the letters in the text (src/ui/scriptRuns.ts).
 */
export const cyrillicFontFamily: Record<FontWeight, string> = {
  400: 'NotoSansCyr_400Regular',
  600: 'NotoSansCyr_600SemiBold',
  700: 'NotoSansCyr_700Bold',
  800: 'NotoSansCyr_800ExtraBold',
  900: 'NotoSansCyr_900Black',
};

/** The font family for a text: Noto Sans when it has Cyrillic letters, else Noto Sans Armenian. */
export function fontFamilyFor(text: string, weight: FontWeight): string {
  return /[\u0400-\u04FF]/.test(text) ? cyrillicFontFamily[weight] : fontFamily[weight];
}

export type TextVariant =
  'display' | 'title' | 'heading' | 'prompt' | 'button' | 'body' | 'label' | 'caption';

export const typography: Record<
  TextVariant,
  { fontSize: number; lineHeight: number; weight: FontWeight }
> = {
  display: { fontSize: 40, lineHeight: 48, weight: 900 },
  title: { fontSize: 28, lineHeight: 36, weight: 800 },
  heading: { fontSize: 21, lineHeight: 28, weight: 800 },
  prompt: { fontSize: 20, lineHeight: 28, weight: 700 },
  button: { fontSize: 19, lineHeight: 24, weight: 800 },
  body: { fontSize: 16, lineHeight: 24, weight: 400 },
  label: { fontSize: 15, lineHeight: 20, weight: 700 },
  caption: { fontSize: 13, lineHeight: 18, weight: 600 },
};

/** Text may grow with the phone's setting up to 200%. */
export const maxFontSizeMultiplier = 2;

export const spacing = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

/** `s`: small tiles inside a tile (the Bible Heroes folder, D98). */
export const radius = { s: 8, m: 16, sheet: 24, round: 999 } as const;

/** The 3D bottom edge of buttons, cards and options. */
export const edgeDepth = 4;
/** A control that can't be used yet, drawn by the system (Apple's sign-in button). */
export const disabledOpacity = 0.4;
export const borderWidth = { thin: 2, ring: 4 } as const;

export const sizes = {
  touchTarget: 48,
  buttonMinHeight: 52,
  optionMinHeight: 60,
  milestoneStone: 96,
  progressBar: 16,
  progressRing: 120,
  progressRingStroke: 12,
  icon: 24,
  iconLarge: 32,
  courseTile: 64,
  /** D98: a person's logo in the people list, on the person's page, and as a related link. */
  personTile: { list: 56, header: 96, related: 40 },
  courseTextMin: 160,
  courseBadge: 11,
  iconMilestone: 40,
  contentMaxWidth: 560,
  screenPadding: 16,
  screenPaddingTablet: 24,
  tabletMinWidth: 600,
  /** Hero sizes (docs/design.md, "The hero"). */
  hero: {
    s: 48,
    road: 64,
    /** The current lesson's lamp on the road (S05). Its height must fit in `roadSizes.row`. */
    roadCurrent: 84,
    /** The lamp on Me's streak card (S10). In the layout it still takes only a `road` box. */
    streak: 90,
    m: 96,
    l: 160,
  },
  /** Below this, the hero leaves out its extras (dots, zzz, sparkles, wave lines). */
  heroExtrasMin: 64,
  feedbackTextMin: 160,
  feedbackGlow: 120,
  feedbackOverhang: 64,
  /** Preset avatar sizes (Task 4.1). */
  avatar: { s: 36, m: 56, l: 80 },
  /** The invite QR code on S20 (Task 4.4): big enough to scan from another phone. */
  qrCode: 220,
  /** The quiet zone around a QR code, which scanners need. */
  qrQuietZone: 16,
  confettiPiece: 10,
  /** The supporter badge (D92): readable down to inline, next to a username. */
  supporterBadge: { inline: 18, s: 24, m: 40, l: 96 },
} as const;

/**
 * The hero's own colours (docs/hero/HERO-SPEC.md). It is a character, not UI: the same in light
 * and dark mode, except its shadow. The lamp's body, arms, handle and collar come from its lamp
 * style (lampStyleColors); everything here is the same in every style.
 */
export const heroColors = {
  gold: '#FAB005',
  goldDark: '#E8A200',
  ink: '#10233B',
  eye: '#FFFFFF',
  tongue: '#F06A5A',
  flameOuter: '#FF922B',
  flameMiddle: '#FAB005',
  flameCore: '#FFF3BF',
  paper: '#FFF8E6',
  paperLines: '#C9B48A',
  shadow: { light: { color: '#000000', opacity: 0.1 }, dark: { color: '#FFFFFF', opacity: 0.16 } },
} as const;

/**
 * Each lamp style's colours (D92, docs/sketches/support/lamp-*.svg): body, edge (the darker rim,
 * the handle and front arms), highlight, brows and collar, plus its pattern's colours. `accent`
 * (thought dots, wave lines) and `zzz` must show on both the day and the night background. The flame,
 * eyes, mouth, sparkles and book are not here: they never change. `original` is today's lamp.
 */
export const lampStyleColors = {
  original: {
    body: '#1C7ED6',
    edge: '#1864AB',
    highlight: '#4DABF7',
    brow: '#0B3C6E',
    collar: '#FAB005',
    collarShade: '#E8A200',
    accent: '#4DABF7',
    zzz: '#1864AB',
  },
  pomegranate: {
    body: '#D6293E',
    edge: '#991B2C',
    highlight: '#FF8D97',
    brow: '#6B0F1C',
    collar: '#FAB005',
    collarShade: '#E8A200',
    accent: '#D6293E',
    zzz: '#D6293E',
    seed: '#FFB3BC',
    crown: '#E8A200',
  },
  apricot: {
    body: '#FFAE4F',
    edge: '#DB7A1B',
    highlight: '#FFE3B8',
    brow: '#9A4B06',
    collar: '#74B816',
    collarShade: '#5C940D',
    accent: '#DB7A1B',
    zzz: '#DB7A1B',
    cheek: '#FF6B4A',
    leaf: '#74B816',
    leafVein: '#4C7A0A',
  },
  sevan: {
    body: '#22B8CF',
    edge: '#0B7285',
    highlight: '#A5F0F8',
    brow: '#07505E',
    collar: '#FAB005',
    collarShade: '#E8A200',
    accent: '#0B7285',
    zzz: '#0B7285',
    water: '#0C8599',
    foam: '#E3FAFC',
  },
  stone: {
    body: '#DB9278',
    edge: '#A35F47',
    highlight: '#F6CDB9',
    brow: '#6B3524',
    collar: '#8D6E63',
    collarShade: '#6D5148',
    accent: '#A35F47',
    zzz: '#A35F47',
  },
  stars: {
    body: '#4A5BD4',
    edge: '#2B367F',
    highlight: '#AEBBFF',
    brow: '#1B2459',
    collar: '#CED4DA',
    collarShade: '#ADB5BD',
    accent: '#4A5BD4',
    zzz: '#4A5BD4',
    star: '#FFE066',
    starWhite: '#FFFFFF',
  },
  olive: {
    body: '#7F9F3B',
    edge: '#55701F',
    highlight: '#CFE39A',
    brow: '#374B12',
    collar: '#C08A4A',
    collarShade: '#9A6A33',
    accent: '#7F9F3B',
    zzz: '#7F9F3B',
    leaf: '#EAF3CF',
  },
} as const;

/** The supporter badge (D92, docs/sketches/support/supporter-badge.svg); its flame is the hero's. */
export const supporterBadgeColors = {
  petal: '#FAB005',
  petalShade: '#C77700',
  disc: '#1864AB',
} as const;

/** Durations in ms (docs/design.md, "Motion"). */
export const motion = {
  sheetOpen: 180,
  sheetClose: 120,
  press: 100,
  select: 150,
  correct: 250,
  wrong: 300,
  /** How long a wrong pair in match pairs stays on show before it clears. */
  mismatchShow: 700,
  progress: 300,
  streak: 1000,
  banner: 1000,
  countUp: 750,
  lessonComplete: 1500,
  levelComplete: 1500,
  fade: 150,
  maxBlockContinue: 1000,
  selectScale: 1.03,
  shakeDistance: 8,
} as const;

/** The hero's motions (docs/hero/HERO-SPEC.md), in ms unless named otherwise. */
export const heroMotion = {
  blink: 120,
  blinkEveryMin: 3000,
  blinkEveryMax: 6000,
  flicker: 1200,
  breathe: 3000,
  breatheSleepy: 4500,
  waveSwing: 280,
  waveDegrees: 15,
  hop: 320,
  landSquash: 80,
  landRecover: 140,
  hopHeight: 8,
  jumpHeight: 18,
  shake: 70,
  shakeDistance: 4,
  oopsDip: 150,
  flare: 1000,
  sparkles: 900,
  thoughtDot: 350,
  drift: 2600,
  driftDistance: 3,
  zzz: 2400,
  crossFade: 200,
} as const;

export const springs = {
  progress: { damping: 16, stiffness: 180 },
  pop: { damping: 10, stiffness: 220 },
  /** The hero's size and its flame growing with the streak. */
  hero: { damping: 14, stiffness: 120 },
} as const;

/** A course's colour id; courses without their own colour use Simple Bible's. */
export function courseColorId(courseId: string): CourseColorId {
  return courseId in courseColors.light ? (courseId as CourseColorId) : 'simple-bible';
}

/** S05 at night (dark mode): navy sky, stars, gold-lit sand behind, cold lamps ahead. */
const nightRoad = {
  sky: '#142239',
  tabBar: '#101D32',
  tabMuted: '#94A9CC',
  tabActive: dark.gold,
  /** The pill behind the selected tab's icon: a warm gold glow on the night footer. */
  tabPill: '#3D3A26',
  panel: '#1C2E4A',
  /** The level card: `panel`, a little see-through over the scene (text checked on panel and sky). */
  glass: 'rgba(28, 46, 74, 0.86)',
  /** The 3D bottom edge of the course and streak pills. */
  pillEdge: '#0B1626',
  border: '#354D70',
  /** The level card's progress bar. */
  barTrack: '#2E4466',
  barFill: '#FFDC67',
  /** The streak number and flame in the streak pill. */
  streak: '#FFA94D',
  text: '#F7FAFF',
  muted: '#C1D0E9',
  star: '#E0ECFF',
  /** Gold words on the scene ("2 of 7 lamps lit", "Level 2"). */
  gold: '#FFDC67',
  /** The warm light around lit lamps and the hero, and the sun's shine. */
  glow: '#FFDC67',
  sunrise: '#F8C73F',
  horizon: '#B39545',
  trail: '#2B4063',
  trailEdge: '#203251',
  sand: '#DEC582',
  sandEdge: '#FDE7A2',
  clay: '#CC8146',
  base: '#84452A',
  lip: '#FFE0A6',
  cold: '#829AC4',
  coldBase: '#50668E',
  coldLip: '#C1D0E9',
  /** The small shadow under a lamp. */
  shadow: '#142239',
  action: '#126FC2',
  actionEdge: '#08477E',
  onAction: '#F7FAFF',
  /** Day only (no hills or trees at night): the same as the sky. */
  hillFar: '#142239',
  hillNear: '#142239',
  treeLeaf: '#142239',
  treeTrunk: '#142239',
} as const;

export type RoadColors = { [K in keyof typeof nightRoad]: string };

/** S05 by day (light mode): warm morning sky, soft hills, gold-lit sand behind, pale clay ahead. */
const dayRoad: RoadColors = {
  sky: '#FFF6E8',
  tabBar: '#FFFFFF',
  tabMuted: '#6A5641',
  tabActive: '#8A4F00',
  tabPill: '#FFE8A8',
  panel: '#FFFFFF',
  glass: 'rgba(255, 255, 255, 0.9)',
  pillEdge: '#E6D5B5',
  border: '#EEDFC4',
  barTrack: '#F3EADB',
  barFill: '#F2B01E',
  streak: '#B25400',
  text: '#2B2117',
  muted: '#6A5641',
  star: '#FFFFFF',
  gold: '#8A4F00',
  glow: '#FFC93C',
  sunrise: '#FFD43B',
  horizon: '#E0B04A',
  trail: '#EDE3D3',
  trailEdge: '#DCCDB4',
  sand: '#F4C65A',
  sandEdge: '#FBE3A0',
  clay: '#C47A3F',
  base: '#8A4A26',
  lip: '#FFE0A6',
  /** Unlit lamps: a shade darker than the road, so they stand out, but pale beside lit clay. */
  cold: '#C9B897',
  coldBase: '#8A7656',
  coldLip: '#F6EEE0',
  shadow: '#6A5641',
  action: '#1971C2',
  actionEdge: '#13599A',
  onAction: '#FFFFFF',
  hillFar: '#F6E7CB',
  hillNear: '#E6EACB',
  treeLeaf: '#B5C48A',
  treeTrunk: '#8C6B4A',
};

/** D85: the road follows the phone's theme: day scene in light mode, night scene in dark mode. */
export const roadColors: Record<ColorScheme, RoadColors> = { light: dayRoad, dark: nightRoad };

export const roadSizes = {
  row: 88,
  lamp: 64,
  glow: 120,
  /** The halo around the current lamp: 184 around a 64 lamp, so it grows with the lamp. */
  heroGlow: Math.round((sizes.hero.roadCurrent * 184) / 64),
  sunrise: 92,
  track: 40,
  rim: 4,
  /** The course colour dot in the course pill. */
  dot: 12,
  /** The level card's progress bar. */
  bar: 10,
  /** The pill behind the selected tab's icon. */
  tabPillWidth: 56,
  tabPillHeight: 32,
  /** Tab labels grow with the phone's text setting up to 130%, not 200%: the bar is narrow (D94). */
  tabLabelMaxFontScale: 1.3,
  /** Room added to each measured label, for rounding and kerning, so it never wraps (D94). */
  tabLabelSlack: 2,
  /** Me's week row: one small lamp a day. */
  weekLamp: 40,
} as const;
