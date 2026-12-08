import { fireEvent, render, screen } from '@testing-library/react-native';

import { env } from '@/config/env';
import { i18n } from '@/i18n';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import { MeScreen } from './MeScreen';

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

describe('Me', () => {
  beforeEach(async () => {
    env.contentChannel = 'development';
    useProgress.setState({ results: [fakeResult()] });
    useSettings.setState(DEFAULT_SETTINGS);
    await i18n.changeLanguage('en');
  });

  it('R1: the language switches at once', async () => {
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /^App language/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Հայերեն' }));
    expect(useSettings.getState().uiLanguage).toBe('hy');
    await i18n.changeLanguage('en');
  });

  it('D1: changing the daily goal records it from today', async () => {
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /^Daily goal/ }));
    await fireEvent.press(screen.getByRole('radio', { name: /^20 min · Intense,/ }));
    expect(useSettings.getState().dailyGoal).toBe(20);
    expect(useSettings.getState().goalHistory).toHaveLength(1);
  });

  it('Reset progress needs two confirmations', async () => {
    await render(<MeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: /^Reset progress/ }));
    await fireEvent.press(screen.getByRole('button', { name: 'Reset' }));
    expect(useProgress.getState().results).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Yes, delete my progress' }));
    expect(useProgress.getState().results).toEqual([]);
  });

  it('Reset progress is not offered in production builds', async () => {
    env.contentChannel = 'production';
    await render(<MeScreen />);
    expect(screen.queryByRole('button', { name: /^Reset progress/ })).toBeNull();
    expect(screen.getByText(/production/)).toBeOnTheScreen();
  });
});
