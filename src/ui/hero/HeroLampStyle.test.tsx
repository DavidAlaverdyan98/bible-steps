import { render, screen } from '@testing-library/react-native';

import { Hero } from './Hero';
import { LampStyleProvider } from './LampStyleContext';
import { LAMP_STYLES } from './lampStyles';
import { HERO_MOODS, type HeroMood } from './moods';
import { hasOpenEyes } from './parts';

/* The test renderer turns SVG colours into numbers and drops strokes, so here every SVG element
   renders as a plain element that keeps the props it was given: the drawing, colour for colour. */
jest.mock('react-native-svg', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const svg = ({ children }: { children?: import('react').ReactNode }) =>
    createElement(View, null, children);
  return {
    __esModule: true,
    default: svg,
    Svg: svg,
    Path: 'Path',
    Rect: 'Rect',
    Circle: 'Circle',
    Ellipse: 'Ellipse',
    G: 'G',
    Text: ({ children, ...props }: { children?: unknown }) =>
      createElement('SvgText', { ...props, label: children }),
  };
});

type Node = { type: unknown; props: Record<string, unknown>; children: (Node | string)[] };
const SHAPES = new Set(['Path', 'Rect', 'Circle', 'Ellipse', 'G', 'SvgText']);
const hidden = { includeHiddenElements: true } as const;

/** Every shape under a node, in paint order, with the props it is drawn with. */
function shapes(node: Node): string[] {
  const own =
    typeof node.type === 'string' && SHAPES.has(node.type)
      ? [
          `${node.type} ${JSON.stringify(node.props, (k, v: unknown) => (k === 'children' ? undefined : v))}${node.children.filter((c) => typeof c === 'string').join('')}`,
        ]
      : [];
  return [...own, ...node.children.flatMap((c) => (typeof c === 'string' ? [] : shapes(c)))];
}

const drawing = (id: string | RegExp) =>
  screen.getAllByTestId(id, hidden).flatMap((n) => shapes(n as unknown as Node));

describe('lamp styles on the hero (D92)', () => {
  it.each(HERO_MOODS)('D92: original draws today’s lamp exactly (%s)', async (mood) => {
    await render(<Hero mood={mood} size="m" />);
    const byDefault = drawing(`hero-${mood}`);
    expect(byDefault).toMatchSnapshot();
    await render(<Hero mood={mood} size="m" lampStyle="original" />);
    expect(drawing(`hero-${mood}`)).toEqual(byDefault);
  });

  /** The parts that never change with the style: the streak's flame, the eyes, sparkles, book. */
  const fixedParts = HERO_MOODS.map((mood): [HeroMood, (string | RegExp)[]] => [
    mood,
    [
      /^hero-flame-/,
      ...(hasOpenEyes(mood) ? ['hero-eyes'] : []),
      ...(mood === 'cheer' ? ['hero-sparkles'] : []),
      ...(mood === 'reading' ? ['hero-book'] : []),
    ],
  ]);

  it.each(fixedParts)(
    'D92: the flame, eyes, sparkles and book are the same in every style (%s)',
    async (mood, ids) => {
      await render(<Hero mood={mood} size="m" />);
      const original = ids.map(drawing);
      for (const style of LAMP_STYLES) {
        await render(<Hero mood={mood} size="m" lampStyle={style.id} />);
        expect(ids.map(drawing)).toEqual(original);
      }
    },
  );

  it.each(LAMP_STYLES.filter((s) => s.id !== 'original'))(
    'D92: $id draws its own body colours in every mood',
    async (style) => {
      for (const mood of HERO_MOODS) {
        await render(<Hero mood={mood} size="m" lampStyle={style.id} />);
        const all = drawing(`hero-${mood}`).join('\n');
        for (const colour of [style.colors.body, style.colors.edge, style.colors.collar]) {
          expect(all).toContain(colour);
        }
      }
    },
  );

  it('D92: a hero inside LampStyleProvider wears the provided lamp', async () => {
    await render(<Hero mood="idle" size="m" lampStyle="apricot" />);
    const apricot = drawing('hero-idle');
    await render(
      <LampStyleProvider lamp="apricot">
        <Hero mood="idle" size="m" />
      </LampStyleProvider>,
    );
    expect(drawing('hero-idle')).toEqual(apricot);
  });

  it('D92: an explicit lampStyle wins over the provided lamp', async () => {
    await render(<Hero mood="idle" size="m" />);
    const original = drawing('hero-idle');
    await render(
      <LampStyleProvider lamp="apricot">
        <Hero mood="idle" size="m" lampStyle="original" />
      </LampStyleProvider>,
    );
    expect(drawing('hero-idle')).toEqual(original);
  });
});
