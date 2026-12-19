import { render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { ReduceMotion, useReducedMotion, withTiming } from 'react-native-reanimated';

import { heroMotion } from '../tokens';
import { flameHeight } from './flame';
import { Hero } from './Hero';
import { HeroStreakProvider, resetHeroFlameMemory } from './HeroStreak';

jest.mock('react-native-reanimated', () => {
  const actual =
    jest.requireActual<typeof import('react-native-reanimated')>('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: jest.fn(() => false),
    withTiming: jest.fn((...args: Parameters<typeof actual.withTiming>) =>
      actual.withTiming(...args),
    ),
  };
});
const reduceMotion = (on: boolean) => jest.mocked(useReducedMotion).mockReturnValue(on);

const hidden = { includeHiddenElements: true } as const;
const opacityOf = (id: string) =>
  (StyleSheet.flatten(screen.getByTestId(id, hidden).props.style) as { opacity?: number }).opacity;
const flameId = (from: number, to: number) =>
  `hero-flame-${Math.round(flameHeight(from))}-${Math.round(flameHeight(to))}`;

function withStreak(streak: number, props: ComponentProps<typeof Hero>) {
  return (
    <HeroStreakProvider value={{ streak }}>
      <Hero {...props} />
    </HeroStreakProvider>
  );
}

beforeEach(() => resetHeroFlameMemory());
afterEach(() => reduceMotion(false));

describe('the App lamp (D36, HERO-SPEC)', () => {
  it.each([
    ['wave', ['hero-wave-arm', 'hero-wave-lines']],
    ['cheer', ['hero-sparkles']],
    ['thinking', ['hero-thought-dots']],
    ['sleepy', ['hero-zzz']],
  ] as const)('D36: %s draws its own parts', async (mood, parts) => {
    await render(<Hero mood={mood} size="m" />);
    for (const id of parts) expect(screen.getByTestId(id, hidden)).toBeOnTheScreen();
  });

  it.each(['wave', 'cheer', 'thinking', 'sleepy'] as const)(
    'D36: below 64 px (%s at size s) the extras are left out',
    async (mood) => {
      await render(<Hero mood={mood} size="s" />);
      for (const id of ['hero-wave-lines', 'hero-sparkles', 'hero-thought-dots', 'hero-zzz']) {
        expect(screen.queryByTestId(id, hidden)).toBeNull();
      }
      // The waving arm is the pose, not an extra.
      if (mood === 'wave') expect(screen.getByTestId('hero-wave-arm', hidden)).toBeOnTheScreen();
    },
  );

  it.each([0, 3, 30, 100])('D36: the flame is the size of a %d-day streak', async (days) => {
    await render(withStreak(days, { mood: 'idle' }));
    expect(screen.getByTestId(flameId(days, days), hidden)).toBeOnTheScreen();
  });

  it('D36, D71: the flame always burns at full brightness (no grace days)', async () => {
    await render(withStreak(5, { mood: 'idle' }));
    expect(opacityOf(flameId(5, 5))).toBe(1);
  });

  it('D36: when the streak goes up, the flame grows from the old size, once', async () => {
    const view = await render(withStreak(2, { mood: 'happy' }));
    await view.rerender(withStreak(3, { mood: 'happy' }));
    expect(screen.getByTestId(flameId(2, 3), hidden)).toBeOnTheScreen();
    await view.unmount();

    // The next hero in view shows the new size without growing again.
    await render(withStreak(3, { mood: 'idle' }));
    expect(screen.getByTestId(flameId(3, 3), hidden)).toBeOnTheScreen();
  });

  it('D36: a hero that appears after the streak went up (the Complete screen) grows the flame', async () => {
    const before = await render(withStreak(2, { mood: 'oops', size: 's' }));
    await before.unmount();
    await render(withStreak(3, { mood: 'cheer', size: 'l' }));
    expect(screen.getByTestId(flameId(2, 3), hidden)).toBeOnTheScreen();
  });

  it('D36: with reduce motion the flame change is shown too (a fade, not a spring)', async () => {
    reduceMotion(true);
    jest.mocked(withTiming).mockClear();
    const view = await render(withStreak(2, { mood: 'happy' }));
    await view.rerender(withStreak(3, { mood: 'happy' }));
    expect(screen.getByTestId(flameId(2, 3), hidden)).toBeOnTheScreen();
    expect(withTiming).toHaveBeenCalledWith(1, {
      duration: heroMotion.crossFade * 2,
      reduceMotion: ReduceMotion.Never,
    });
  });

  it('D36: with reduce motion each mood is a still pose with its parts', async () => {
    reduceMotion(true);
    await render(<Hero mood="cheer" size="l" />);
    expect(opacityOf('hero-sparkles')).toBe(1);
  });

  it.each([true, false])(
    'S05: road runs only flame flicker when allowed (reduced %s)',
    async (reduced) => {
      reduceMotion(reduced);
      jest.mocked(withTiming).mockClear();
      const view = await render(<Hero mood="idle" roadMotion="flame" />);
      expect(withTiming).toHaveBeenCalledTimes(reduced ? 0 : 1);
      if (!reduced)
        expect(withTiming).toHaveBeenCalledWith(
          1,
          expect.objectContaining({ duration: heroMotion.flicker / 2 }),
        );
      jest.mocked(withTiming).mockClear();
      await view.rerender(<Hero mood="idle" roadMotion="still" />);
      expect(withTiming).not.toHaveBeenCalled();
    },
  );

  it('D36: decorative; its line is real text', async () => {
    await render(<Hero mood="wave" say="Hi!" />);
    expect(screen.getByText('Hi!')).toBeOnTheScreen();
    expect(screen.getByTestId('hero-wave', hidden)).toHaveProp('accessibilityElementsHidden', true);
  });
});
