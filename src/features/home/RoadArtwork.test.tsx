import { render, screen } from '@testing-library/react-native';

import { ThemeOverride } from '@/ui/theme';
import { RoadLamp } from './RoadLamp';
import { landOf } from './RoadArtwork';
import { roadStops } from './roadGeometry';

it('D85: by day each level climbs from near hills through far hills to open sky', () => {
  expect([1, 2, 3, 4, 5, 6, 7].map(landOf)).toEqual([
    'near',
    'near',
    'far',
    'far',
    'far',
    'sky',
    'sky',
  ]);
});

it.each(['light', 'dark'] as const)(
  'D85: a lamp keeps its label and action in the %s scene',
  async (scheme) => {
    const stop = roadStops(3, 320, 88)[1]!;
    await render(
      <ThemeOverride scheme={scheme}>
        <RoadLamp
          state="unlocked"
          title="Sample"
          number={2}
          last={false}
          width={320}
          height={88}
          stop={stop}
          ahead={false}
          behind
          visible={false}
          mood="idle"
          onPress={() => {}}
        />
      </ThemeOverride>,
    );
    expect(screen.getByRole('button', { name: 'Lesson 2, Sample, unlocked' })).toBeEnabled();
  },
);
