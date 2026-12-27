import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ThemeOverride } from '@/ui/theme';
import { roadSizes } from '@/ui/tokens';
import { RoadSegment, Sunrise } from './RoadArtwork';
import { RoadStart, RoadStrip } from './RoadPieces';
import { roadStops, roadWidth } from './roadGeometry';

type Node = { type: string; props: Record<string, unknown>; children: unknown[] | null };

/** Every stroke width drawn on the road (paths only: the lamps and halo have none). */
function strokes(tree: unknown): number[] {
  if (Array.isArray(tree)) return tree.flatMap(strokes);
  if (!tree || typeof tree !== 'object') return [];
  const node = tree as Node;
  const own = node.type === 'RNSVGPath' ? [Number(node.props.strokeWidth)] : [];
  return [...own.filter((w) => w > 0), ...strokes(node.children ?? [])];
}

const flat = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

describe.each(['light', 'dark'] as const)(
  'S05: the same road width at every join (%s)',
  (scheme) => {
    it('under the sunrise: the road keeps its width and centre, not the sun’s scale', async () => {
      await render(
        <ThemeOverride scheme={scheme}>
          <Sunrise lit />
        </ThemeOverride>,
      );
      for (const [part, width] of [
        ['edge', roadWidth.edge],
        ['fill', roadWidth.fill],
      ] as const) {
        const rect = screen.getByTestId(`sunrise-road-${part}`, { includeHiddenElements: true });
        expect(Number(rect.props.width)).toBe(width);
        // Centred in the sunrise, which is centred over the road.
        expect(Number(rect.props.x) + width / 2).toBe(roadSizes.sunrise / 2);
        // It reaches the bottom of the sunrise, where the lamp row below starts.
        expect(Number(rect.props.y) + Number(rect.props.height)).toBeCloseTo(
          roadSizes.sunrise * 0.6,
        );
      }
    });

    it('behind a level card: a centred strip of the same width from top to bottom', async () => {
      await render(
        <ThemeOverride scheme={scheme}>
          <RoadStrip lit ground top={0} />
        </ThemeOverride>,
      );
      for (const [part, width] of [
        ['edge', roadWidth.edge],
        ['fill', roadWidth.fill],
      ] as const) {
        expect(flat(`road-strip-${part}`)).toMatchObject({
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: '50%',
          width,
          marginLeft: -width / 2,
        });
      }
    });

    it('lamp rows, the start and the strip all use the one road width', async () => {
      const stop = roadStops(3, 320, 88)[1]!;
      await render(
        <ThemeOverride scheme={scheme}>
          <RoadSegment
            width={320}
            height={88}
            stop={stop}
            level={1}
            number={2}
            last={false}
            behind
            ahead={false}
            glow="current"
          />
          <RoadStart width={320} height={64} lit />
        </ThemeOverride>,
      );
      const widths = strokes(screen.toJSON());
      expect(widths.length).toBeGreaterThanOrEqual(8);
      expect(new Set(widths)).toEqual(new Set([roadWidth.edge, roadWidth.fill]));
    });
  },
);
