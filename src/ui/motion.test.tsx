import { act, render, screen, userEvent } from '@testing-library/react-native';
import { useRef } from 'react';
import { AccessibilityInfo, Text as RNText, View, type HostInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { RoadLamp } from '@/features/home/RoadLamp';
import { roadStops } from '@/features/home/roadGeometry';

import { Confetti } from './Confetti';
import { EmptyState } from './EmptyState';
import { Hero } from './hero/Hero';
import { HERO_MOODS } from './hero/moods';
import { MilestoneStone } from './PathStone';
import { PopIn } from './PopIn';
import { Sheet } from './Sheet';
import { StreakChip } from './StreakChip';
import { roadSizes, sizes } from './tokens';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual('react-native-reanimated'),
  useReducedMotion: jest.fn(() => false),
}));
const reduceMotion = (on: boolean) => jest.mocked(useReducedMotion).mockReturnValue(on);

afterEach(() => reduceMotion(false));

it('D37: reduced motion keeps the current lamp readable and pressable at full size', async () => {
  reduceMotion(true);
  const onPress = jest.fn();
  await render(
    <RoadLamp
      state="current"
      last={false}
      stop={roadStops(1, 320, 88)[0]!}
      number={1}
      width={320}
      height={88}
      behind
      ahead={false}
      visible
      mood="idle"
      title="Next"
      onPress={onPress}
    />,
  );
  const lamp = screen.getByRole('button', { name: 'Lesson 1, Next, current lesson' });
  expect(lamp).toHaveStyle({ width: sizes.hero.roadCurrent, minHeight: roadSizes.lamp });
  await userEvent.press(lamp);
  expect(onPress).toHaveBeenCalledTimes(1);
});

describe('Hero', () => {
  it.each(HERO_MOODS)('D36: draws the %s mood, moving and still', async (mood) => {
    await render(<Hero mood={mood} size="s" />);
    expect(screen.getByTestId(`hero-${mood}`, { includeHiddenElements: true })).toBeOnTheScreen();
    reduceMotion(true);
    await render(<Hero mood={mood} size="l" />);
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

  it('D28: gives long feedback a scrollable body and a separate action', async () => {
    await render(
      <Sheet visible footer={<RNText>Continue</RNText>}>
        <RNText>{'Երկար բացատրություն։ '.repeat(40)}</RNText>
      </Sheet>,
    );
    expect(screen.getByText(/Երկար/)).toBeOnTheScreen();
    expect(screen.getByText('Continue')).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).toContain('"keyboardShouldPersistTaps":"handled"');
  });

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

  it('D88: appears immediately with reduce motion', async () => {
    reduceMotion(true);
    await render(<SheetHarness visible />);
    expect(screen.getByText('Continue')).toBeOnTheScreen();
  });
});

describe('MilestoneStone, StreakChip and PopIn', () => {
  it('D67: MilestoneStone renders decorative lit trophy in both moving and reduce-motion modes', async () => {
    await render(<MilestoneStone courseId="simple-bible" />);
    const stone = screen.getByTestId('milestone-stone-lit', { includeHiddenElements: true });
    expect(stone).toHaveProp('accessibilityElementsHidden', true);

    reduceMotion(true);
    await render(<MilestoneStone courseId="apologetics" />);
    expect(
      screen.getByTestId('milestone-stone-lit', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it('D37: StreakChip flips up when fromDays grew and stays still with reduce motion', async () => {
    await render(<StreakChip days={4} fromDays={3} />);
    expect(screen.getByLabelText('Streak: 4 days')).toBeOnTheScreen();
    expect(screen.getByText('3', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('4', { includeHiddenElements: true })).toBeOnTheScreen();

    reduceMotion(true);
    await render(<StreakChip days={4} fromDays={3} />);
    expect(screen.getByLabelText('Streak: 4 days')).toBeOnTheScreen();
    expect(screen.queryByText('3')).toBeNull();
  });

  it('D37: PopIn renders its children in normal and reduce-motion modes', async () => {
    await render(
      <PopIn>
        <RNText>Pop!</RNText>
      </PopIn>,
    );
    expect(screen.getByText('Pop!')).toBeOnTheScreen();

    reduceMotion(true);
    await render(
      <PopIn>
        <RNText>Still!</RNText>
      </PopIn>,
    );
    expect(screen.getByText('Still!')).toBeOnTheScreen();
  });
});
