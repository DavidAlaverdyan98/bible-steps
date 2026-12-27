import { contrastRatio } from './contrast';
import { roadColors, colors, courseColors, type ColorScheme, type Colors } from './tokens';

const schemes: ColorScheme[] = ['light', 'dark'];

/** Normal-size text colours and every background they are used on: 4.5:1. */
const textColors: (keyof Colors)[] = [
  'text',
  'textMuted',
  'primaryText',
  'successText',
  'errorText',
  'streakText',
];
const textBackgrounds: (keyof Colors)[] = [
  'background',
  'surface',
  'surfaceAlt',
  'primarySoft',
  'successSoft',
  'errorSoft',
];

/** Fills and the large bold labels or icons on them: 3:1. */
const fillPairs: [label: keyof Colors, fill: keyof Colors][] = [
  ['onPrimary', 'primary'],
  ['onSuccess', 'success'],
  ['onError', 'error'],
  ['onGold', 'gold'],
  ['textMuted', 'surfaceAlt'], // disabled button label
  ['textMuted', 'locked'],
];

describe('contrastRatio', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });

  it('rejects a colour that is not #RRGGBB', () => {
    expect(() => contrastRatio('red', '#FFFFFF')).toThrow('Not a #RRGGBB colour');
  });
});

describe.each(schemes)('D29: contrast in the %s theme', (scheme) => {
  const c = colors[scheme];

  it.each(textColors.flatMap((fg) => textBackgrounds.map((bg) => [fg, bg] as const)))(
    'text colour %s on %s is at least 4.5:1',
    (fg, bg) => {
      expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('D88: sheet actions, warnings and celebrations meet 4.5:1', () => {
    expect(contrastRatio(c.onPrimary, c.sheetAction)).toBeGreaterThanOrEqual(4.5);
    for (const ink of [c.warmText, c.text, c.textMuted]) {
      expect(contrastRatio(ink, c.warmSoft)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('S08: feedback actions and the answer box meet 4.5:1', () => {
    expect(contrastRatio(c.onSuccess, c.correctAction)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.onAcknowledge, c.acknowledge)).toBeGreaterThanOrEqual(4.5);
    for (const text of [c.errorText, c.text, c.textMuted]) {
      expect(contrastRatio(text, c.answerBox)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("D92: the Support button's dark text on the collar gold meets 4.5:1", () => {
    expect(contrastRatio(c.onSupportAction, c.supportAction)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(fillPairs)('label %s on fill %s is at least 3:1', (label, fill) => {
    expect(contrastRatio(c[label], c[fill])).toBeGreaterThanOrEqual(3);
  });

  it.each(Object.entries(courseColors[scheme]))(
    'course %s: label on fill is at least 3:1',
    (_id, course) => {
      expect(contrastRatio(course.label, course.fill)).toBeGreaterThanOrEqual(3);
    },
  );
});

describe.each(schemes)('D85: the road scene in the %s theme', (scheme) => {
  const road = roadColors[scheme];
  const theme = colors[scheme];

  it('S14: the course actions and Learning now badge meet 4.5:1', () => {
    for (const color of Object.values(courseColors[scheme])) {
      expect(contrastRatio(color.action, road.panel)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(color.label, color.action)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(road.tabActive, road.tabPill)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps labels and controls readable on the road', () => {
    for (const bg of [road.sky, road.panel, road.trail]) {
      for (const fg of [road.text, road.muted, road.gold]) {
        expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
    // The streak pill and the level card (its see-through panel lies between panel and sky).
    for (const bg of [road.sky, road.panel]) {
      expect(contrastRatio(road.streak, bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(road.onAction, road.action)).toBeGreaterThanOrEqual(4.5);
    // Lamps ahead stand out from the unlit road by their body or their rim.
    const ahead = Math.max(
      contrastRatio(road.cold, road.trail),
      contrastRatio(road.coldBase, road.trail),
    );
    expect(ahead).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(road.base, road.sand)).toBeGreaterThanOrEqual(3);
  });

  it("keeps the theme's text readable on the sky and on Me's scene cards (D87)", () => {
    for (const fg of [theme.text, theme.textMuted, theme.streakText, theme.primaryText]) {
      for (const bg of [road.sky, road.panel]) {
        expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('matches the theme: day for light, night for dark', () => {
    const lighter = contrastRatio(road.sky, '#000000') > contrastRatio(road.sky, '#FFFFFF');
    expect(lighter).toBe(scheme === 'light');
  });
});

it('S05: the night bar fill stands out from its track', () => {
  expect(contrastRatio(roadColors.dark.barFill, roadColors.dark.barTrack)).toBeGreaterThanOrEqual(
    3,
  );
});

it.each(schemes)(
  'D29, D85: tab labels and icons stay readable on the %s footer and pill',
  (scheme) => {
    const road = roadColors[scheme];
    for (const ink of [road.tabActive, road.tabMuted]) {
      expect(contrastRatio(ink, road.tabBar)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(road.tabActive, road.tabPill)).toBeGreaterThanOrEqual(4.5);
  },
);

it('S05: the night footer keeps lamp gold for the selected tab', () => {
  expect(roadColors.dark.tabActive).toBe(colors.dark.gold);
});

it('S05 by day: unlit lamps stand out from the road, yet look unlit beside lit clay', () => {
  const road = roadColors.light;
  expect(contrastRatio(road.cold, road.trail)).toBeGreaterThanOrEqual(1.5);
  expect(contrastRatio(road.cold, road.trailEdge)).toBeGreaterThanOrEqual(1.2);
  // Lighter than lit clay: still clearly cold.
  expect(contrastRatio(road.cold, '#000000')).toBeGreaterThan(contrastRatio(road.clay, '#000000'));
});
