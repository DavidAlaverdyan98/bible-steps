import { fireEvent, render, screen } from '@testing-library/react-native';

import { i18n } from '@/i18n';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

import { DevProgressPanel } from './DevProgressPanel';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

describe('DevProgressPanel', () => {
  beforeEach(() => {
    useProgress.setState({ results: [] });
    useSettings.setState(DEFAULT_SETTINGS);
  });

  it('R8: a test lesson is saved and counted today', async () => {
    await render(<DevProgressPanel />);
    expect(screen.getByText('Saved lessons: 0')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add a test lesson (4 minutes)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add a test lesson (4 minutes)' }));
    expect(await screen.findByText('Saved lessons: 2')).toBeOnTheScreen();
    expect(screen.getByText('Minutes today: 8')).toBeOnTheScreen();
    expect(useProgress.getState().results[0]?.sync).toBe('local');
  });

  it('deleting progress empties the list', async () => {
    await render(<DevProgressPanel />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add a test lesson (4 minutes)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Delete progress' }));
    expect(await screen.findByText('Saved lessons: 0')).toBeOnTheScreen();
  });

  it('R1: switching the language saves the choice', async () => {
    await render(<DevProgressPanel />);
    await fireEvent.press(screen.getByRole('button', { name: 'Switch language' }));
    expect(useSettings.getState().uiLanguage).toBe('hy');
    await i18n.changeLanguage('en');
  });
});
