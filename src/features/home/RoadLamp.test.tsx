import { render, screen } from '@testing-library/react-native';

import { HERO_ASPECT } from '@/ui/hero/Hero';
import { roadSizes, sizes, spacing } from '@/ui/tokens';

import { lampPlace, RoadLamp, type LampState } from './RoadLamp';
import { roadStops } from './roadGeometry';

const WIDTHS = [320, 360, 412];
const ROW = roadSizes.row;

function renderLamp(state: LampState, width: number, index: number) {
  const stop = roadStops(4, width, ROW)[index]!;
  return render(
    <RoadLamp
      state={state}
      last={false}
      stop={stop}
      number={3}
      width={width}
      height={ROW}
      behind
      ahead={false}
      visible
      mood="idle"
      title="Next"
      onPress={jest.fn()}
    />,
  );
}

it('S05: the current lamp is the bigger hero and fits its row, so it is never cut off', () => {
  expect(sizes.hero.roadCurrent).toBeGreaterThan(sizes.hero.road);
  expect(sizes.hero.roadCurrent * HERO_ASPECT).toBeLessThanOrEqual(ROW);
  expect(roadSizes.heroGlow).toBe(Math.round((sizes.hero.roadCurrent * 184) / 64));
});

it.each(WIDTHS)(
  'S05: at %i dp the current lamp stays on its stop, clear of its button',
  (width) => {
    for (const stop of roadStops(4, width, ROW)) {
      const { left, lampWidth, actionSpace } = lampPlace(stop.x, width, true);
      expect(lampWidth).toBe(sizes.hero.roadCurrent);
      expect(left + lampWidth / 2).toBe(stop.x);
      const start = actionSpace.left;
      const end = width - actionSpace.right;
      // The button's side of the row never reaches the lamp, and has room for the button.
      expect(end <= left || start >= left + lampWidth).toBe(true);
      expect(end - start).toBeGreaterThanOrEqual(roadSizes.lamp + spacing.l);
    }
  },
);

it.each(WIDTHS)(
  'S05: at %i dp the tap area is the lamp, whichever way the road bends',
  async (width) => {
    for (const index of [0, 1, 2, 3]) {
      const stop = roadStops(4, width, ROW)[index]!;
      await renderLamp('current', width, index);
      expect(screen.getByRole('button', { name: 'Lesson 3, Next, current lesson' })).toHaveStyle({
        left: stop.x - sizes.hero.roadCurrent / 2,
        width: sizes.hero.roadCurrent,
      });
      expect(screen.getByTestId('road-start')).toBeOnTheScreen();
    }
  },
);

it('S05: the other lamps keep their size', async () => {
  const stop = roadStops(4, 360, ROW)[1]!;
  await renderLamp('unlocked', 360, 1);
  expect(screen.getByRole('button', { name: /Lesson 3/ })).toHaveStyle({
    left: stop.x - roadSizes.lamp / 2,
    width: roadSizes.lamp,
  });
  expect(screen.queryByTestId('road-start')).toBeNull();
});
