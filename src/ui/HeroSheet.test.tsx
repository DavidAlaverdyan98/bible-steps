import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { BackHandler } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Button } from './Button';
import { HeroSheet } from './HeroSheet';
import { SheetHost } from './SheetHost';
import { ThemeOverride } from './theme';
import { motion } from './tokens';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(() => false),
}));
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  jest.mocked(useReducedMotion).mockReturnValue(false);
});

function Example({ next }: { next: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <SheetHost>
      <Button label="Next answer" onPress={next} />
      <HeroSheet
        visible={open}
        title="Continue?"
        variant="correct"
        onRequestClose={() => setOpen(false)}
        primary={{ label: 'Go', onPress: () => setOpen(false) }}
      />
    </SheetHost>
  );
}
it.each([false, true])(
  'D88: first-frame press and immediate next tap (reduced motion %s)',
  async (reduced) => {
    jest.mocked(useReducedMotion).mockReturnValue(reduced);
    const next = jest.fn();
    await render(<Example next={next} />);
    expect(screen.queryByRole('button', { name: 'Next answer' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Go' }));
    expect(screen.queryByRole('button', { name: 'Go' })).toBeNull();
    expect(!!screen.queryByText('Go', { includeHiddenElements: true })).toBe(!reduced);
    await fireEvent.press(screen.getByRole('button', { name: 'Next answer' }));
    expect(next).toHaveBeenCalledTimes(1);
    await act(() => jest.advanceTimersByTime(motion.sheetClose));
    expect(screen.queryByText('Go', { includeHiddenElements: true })).toBeNull();
  },
);
it.each(['light', 'dark'] as const)(
  'D88: safe action comes first and Close cancels in %s',
  async (scheme) => {
    const close = jest.fn(),
      remove = jest.fn();
    await render(
      <ThemeOverride scheme={scheme}>
        <HeroSheet
          visible
          title="Remove?"
          variant="danger"
          onRequestClose={close}
          primary={{ label: 'Keep', onPress: close }}
          secondary={{ label: 'Remove', onPress: remove, destructive: true }}
        />
      </ThemeOverride>,
    );
    expect(screen.getAllByRole('button').map((button) => button.props.accessibilityLabel)).toEqual([
      'Close',
      'Keep',
      'Remove',
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Keep' }));
    expect(close).toHaveBeenCalledTimes(2);
    expect(remove).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
    expect(remove).toHaveBeenCalledTimes(1);
  },
);

it('D88: Android Back takes the safe action even during entry', async () => {
  const add = jest.spyOn(BackHandler, 'addEventListener');
  try {
    await render(<Example next={jest.fn()} />);
    const back = add.mock.calls.at(-1)?.[1];
    await act(() => {
      expect(back?.({ type: 'hardwareBackPress', timeStamp: 0 })).toBe(true);
    });
    expect(screen.getByRole('button', { name: 'Next answer' })).toBeEnabled();
  } finally {
    add.mockRestore();
  }
});
