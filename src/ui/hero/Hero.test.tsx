import { act, render, renderHook, screen } from '@testing-library/react-native';
import { NavigationContext } from 'expo-router/react-navigation';
import type { ComponentProps, ReactNode } from 'react';
import { AppState, StyleSheet, type AppStateStatus } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { flameHeight } from './flame';
import { Hero } from './Hero';
import { HeroStreakProvider, resetHeroFlameMemory } from './HeroStreak';
import { useHeroActive } from './useHeroActive';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(() => false),
}));
const reduceMotion = (on: boolean) => jest.mocked(useReducedMotion).mockReturnValue(on);

const hidden = { includeHiddenElements: true } as const;
const opacityOf = (id: string) =>
  (StyleSheet.flatten(screen.getByTestId(id, hidden).props.style) as { opacity?: number }).opacity;
const flameId = (from: number, to: number) =>
  `hero-flame-${Math.round(flameHeight(from))}-${Math.round(flameHeight(to))}`;

function withStreak(streak: number, props: ComponentProps<typeof Hero>, dimmed = false) {
  return (
    <HeroStreakProvider value={{ streak, dimmed }}>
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

  it('D36: a grace day showing makes the flame a little dimmer', async () => {
    await render(withStreak(5, { mood: 'idle' }, true));
    expect(opacityOf(flameId(5, 5))).toBe(0.85);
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
    const view = await render(withStreak(2, { mood: 'happy' }));
    await view.rerender(withStreak(3, { mood: 'happy' }));
    expect(screen.getByTestId(flameId(2, 3), hidden)).toBeOnTheScreen();
  });

  it('D36: with reduce motion each mood is a still pose with its parts', async () => {
    reduceMotion(true);
    await render(<Hero mood="cheer" size="l" />);
    expect(opacityOf('hero-sparkles')).toBe(1);
  });

  it('D36: decorative; its line is real text', async () => {
    await render(<Hero mood="wave" say="Hi!" />);
    expect(screen.getByText('Hi!')).toBeOnTheScreen();
    expect(screen.getByTestId('hero-wave', hidden)).toHaveProp('accessibilityElementsHidden', true);
  });
});

describe('the hero rests when out of view (D36)', () => {
  type Listener = () => void;
  function fakeNavigation(focused: boolean) {
    const listeners: Record<string, Listener[]> = { focus: [], blur: [] };
    const navigation = {
      isFocused: () => focused,
      addListener: (event: 'focus' | 'blur', fn: Listener) => {
        listeners[event]?.push(fn);
        return () => undefined;
      },
    };
    return { navigation, emit: (event: 'focus' | 'blur') => listeners[event]?.forEach((f) => f()) };
  }

  it('D36: moves while its screen is in view, rests when another screen covers it', async () => {
    const nav = fakeNavigation(true);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <NavigationContext.Provider value={nav.navigation as never}>
        {children}
      </NavigationContext.Provider>
    );
    const { result } = await renderHook(() => useHeroActive(), { wrapper });
    expect(result.current).toBe(true);
    await act(() => nav.emit('blur'));
    expect(result.current).toBe(false);
    await act(() => nav.emit('focus'));
    expect(result.current).toBe(true);
  });

  it('D36: rests while the app is in the background', async () => {
    let change: ((s: AppStateStatus) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
      change = fn as (s: AppStateStatus) => void;
      return { remove: () => undefined } as ReturnType<typeof AppState.addEventListener>;
    });
    const { result } = await renderHook(() => useHeroActive());
    await act(() => change?.('background'));
    expect(result.current).toBe(false);
    await act(() => change?.('active'));
    expect(result.current).toBe(true);
  });
});
