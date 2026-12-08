import { act, render, screen, userEvent } from '@testing-library/react-native';
import { useRef } from 'react';
import { AccessibilityInfo, Text as RNText, View, type HostInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Confetti } from './Confetti';
import { EmptyState } from './EmptyState';
import { Hero } from './hero/Hero';
import { HERO_MOODS, heroMoodIndex } from './hero/moods';
import { Sheet } from './Sheet';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(() => false),
}));
const reduceMotion = (on: boolean) => jest.mocked(useReducedMotion).mockReturnValue(on);

afterEach(() => reduceMotion(false));

describe('Hero', () => {
  it.each(HERO_MOODS)('D36: draws the %s mood, moving and still', async (mood) => {
    await render(<Hero mood={mood} size="s" />);
    expect(screen.getByTestId(`hero-${mood}`, { includeHiddenElements: true })).toBeOnTheScreen();
    reduceMotion(true);
    await render(<Hero mood={mood} size="xl" />);
    expect(screen.getByTestId(`hero-${mood}`, { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('D36: its line is real text; the drawing is hidden from screen readers', async () => {
    await render(<Hero mood="wave" say="Hi!" />);
    expect(screen.getByText('Hi!')).toBeOnTheScreen();
    expect(screen.getByTestId('hero-wave', { includeHiddenElements: true })).toHaveProp(
      'accessibilityElementsHidden',
      true,
    );
  });

  it('D36: mood numbers match the Rive input (0 idle … 7 sleepy)', () => {
    expect(heroMoodIndex('idle')).toBe(0);
    expect(heroMoodIndex('oops')).toBe(4);
    expect(heroMoodIndex('sleepy')).toBe(7);
  });
});

describe('EmptyState', () => {
  it('shows the hero line and an optional button', async () => {
    const onPress = jest.fn();
    await render(<EmptyState line="Nothing here." action={{ label: 'Home', onPress }} />);
    expect(screen.getByText('Nothing here.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Home' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Confetti', () => {
  const random = () => 0.5;

  it('shows nothing until the first burst', async () => {
    await render(<Confetti burstKey={0} count={4} random={random} />);
    expect(screen.toJSON()).toBeNull();
  });

  it('bursts when burstKey changes', async () => {
    await render(<Confetti burstKey={1} count={4} random={random} />);
    expect(screen.toJSON()).not.toBeNull();
  });

  it('shows nothing at all with reduce motion', async () => {
    reduceMotion(true);
    await render(<Confetti burstKey={1} count={4} random={random} />);
    expect(screen.toJSON()).toBeNull();
  });
});

function SheetHarness({ visible, onClose }: { visible: boolean; onClose?: () => void }) {
  const ref = useRef<HostInstance>(null);
  return (
    <Sheet visible={visible} tone="success" onRequestClose={onClose} focusRef={ref}>
      <RNText>Correct!</RNText>
      <View ref={ref}>
        <RNText>Continue</RNText>
      </View>
    </Sheet>
  );
}

describe('Sheet', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows its content and moves screen-reader focus into it', async () => {
    const focus = jest
      .spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      .mockImplementation(() => {});
    await render(<SheetHarness visible />);
    expect(screen.getByText('Correct!')).toBeOnTheScreen();
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
    focus.mockRestore();
  });

  it('is hidden when not visible', async () => {
    await render(<SheetHarness visible={false} />);
    expect(screen.queryByText('Correct!')).toBeNull();
  });

  it('fades instead of sliding with reduce motion', async () => {
    reduceMotion(true);
    await render(<SheetHarness visible />);
    expect(screen.getByText('Continue')).toBeOnTheScreen();
  });
});
