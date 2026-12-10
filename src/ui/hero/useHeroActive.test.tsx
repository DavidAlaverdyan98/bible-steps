import { act, renderHook, screen } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AppState, Text, type AppStateStatus } from 'react-native';

import { useHeroActive } from './useHeroActive';

const hidden = { includeHiddenElements: true } as const;

describe('the hero rests when out of view (D36)', () => {
  function Probe() {
    return <Text>{useHeroActive() ? 'moving' : 'resting'}</Text>;
  }

  it('D36: moves while its screen is in view, rests when another screen covers it', async () => {
    await renderRouter({
      _layout: () => <Stack />,
      index: Probe,
      practice: () => <Text>another screen</Text>,
    });
    expect(screen.getByText('moving')).toBeOnTheScreen();
    await act(() => router.push('/practice'));
    expect(screen.getByText('resting', hidden)).toBeTruthy();
    await act(() => router.back());
    expect(screen.getByText('moving')).toBeOnTheScreen();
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
