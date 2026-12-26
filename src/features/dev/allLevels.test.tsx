import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ContentChannel } from '@/config/parseEnv';

import * as emptyTwin from './allLevels.empty';
import {
  ALL_LEVELS_MARKER,
  AllLevelsSwitch,
  allLevelsAllowed,
  useAllLevelsSwitch,
  useShowAllLevels,
} from './allLevels';

const mockEnv: { contentChannel: ContentChannel } = { contentChannel: 'development' };
// A getter: the mock is made before mockEnv is set (imports are hoisted).
jest.mock('@/config/env', () => ({
  get env() {
    return mockEnv;
  },
}));

describe('"Show all levels" (D95)', () => {
  beforeEach(() => {
    mockEnv.contentChannel = 'development';
    useAllLevelsSwitch.setState({ on: false });
  });

  it('D95: only a development build on the development channel offers it', () => {
    expect(allLevelsAllowed(true, 'development')).toBe(true);
    expect(allLevelsAllowed(false, 'development')).toBe(false);
    expect(allLevelsAllowed(true, 'preview')).toBe(false);
    expect(allLevelsAllowed(true, 'production')).toBe(false);
  });

  it('D95: in a development build the switch is there, off by default, and turns on', async () => {
    expect((await renderHook(() => useShowAllLevels())).result.current).toBe(false);
    await render(<AllLevelsSwitch />);
    const toggle = screen.getByRole('switch', { name: 'Show all levels' });
    expect(screen.getByTestId(ALL_LEVELS_MARKER)).toBeOnTheScreen();
    expect(toggle.props.value).toBe(false);
    await fireEvent(toggle, 'valueChange', true);
    expect(screen.getByRole('switch', { name: 'Show all levels' }).props.value).toBe(true);
    expect((await renderHook(() => useShowAllLevels())).result.current).toBe(true);
  });

  it.each(['preview', 'production'] as const)(
    'D95: on the %s channel there is no switch, and it never counts as on',
    async (channel) => {
      mockEnv.contentChannel = channel;
      useAllLevelsSwitch.setState({ on: true });
      await render(<AllLevelsSwitch />);
      expect(screen.queryByRole('switch')).toBeNull();
      expect((await renderHook(() => useShowAllLevels())).result.current).toBe(false);
    },
  );

  it('D95: the empty twin bundled in preview and production builds has no switch at all', async () => {
    await render(<emptyTwin.AllLevelsSwitch />);
    expect(screen.toJSON()).toBeNull();
    expect(emptyTwin.useShowAllLevels()).toBe(false);
    expect(emptyTwin.allLevelsAllowed(true, 'development')).toBe(false);
  });

  it('D95: the empty twin never carries the marker check:release-bundle looks for', () => {
    const source = readFileSync(join(__dirname, 'allLevels.empty.tsx'), 'utf8');
    expect(source).not.toContain(ALL_LEVELS_MARKER);
  });
});
