import { render, screen, userEvent } from '@testing-library/react-native';
import * as RN from 'react-native';

import { RoadLamp } from '@/features/home/RoadLamp';
import { roadStops } from '@/features/home/roadGeometry';
import { ProgressBar } from './ProgressBar';
import {
  ProgressRing,
  RING_HOLE,
  RING_MAX_FONT_SCALE,
  RING_TEXT_CLEARANCE,
  RING_TEXT_HEIGHT,
  RING_TEXT_WIDTH,
  ringCaption,
} from './ProgressRing';

describe('ProgressBar', () => {
  it('announces "3 of 7" with its value', async () => {
    await render(<ProgressBar done={3} total={7} courseId="simple-bible" />);
    const bar = screen.getByRole('progressbar', { name: '3 of 7' });
    expect(bar).toHaveAccessibilityValue({ min: 0, max: 7, now: 3 });
  });

  it('copes with an empty lesson', async () => {
    await render(<ProgressBar done={0} total={0} />);
    expect(screen.getByRole('progressbar', { name: '0 of 0' })).toBeOnTheScreen();
  });
});

describe('ProgressRing', () => {
  it("reads today's minutes against the goal", async () => {
    await render(<ProgressRing minutes={6} goal={10} />);
    expect(screen.getByLabelText('6 of 10 min today')).toBeOnTheScreen();
  });

  it('says the goal is met, not only with gold', async () => {
    await render(<ProgressRing minutes={12} goal={10} />);
    expect(screen.getByLabelText('12 of 10 min today. Goal met')).toBeOnTheScreen();
  });

  it('accepts fromMinutes to animate filling on Lesson complete', async () => {
    await render(<ProgressRing minutes={8} goal={10} fromMinutes={4} />);
    expect(screen.getByLabelText('8 of 10 min today')).toBeOnTheScreen();
  });

  it('AGENTS #8: hides the decorative check and caps inner text scale at 200% font scale while keeping full label', async () => {
    const spy = jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({
      width: 390,
      height: 844,
      scale: 3,
      fontScale: 2,
    });
    try {
      await render(<ProgressRing minutes={12} goal={10} />);
      expect(screen.getByLabelText('12 of 10 min today. Goal met')).toBeOnTheScreen();
      expect(
        screen.queryByTestId('progress-ring-check', { includeHiddenElements: true }),
      ).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('RoadLamp', () => {
  const props = {
    width: 320,
    height: 88,
    stop: roadStops(1, 320, 88)[0]!,
    last: false,
    visible: true,
    mood: 'idle',
    behind: false,
    ahead: false,
    onPress: jest.fn(),
  } as const;
  it('a done lamp can be pressed to repeat the lesson', async () => {
    const onPress = jest.fn();
    await render(
      <RoadLamp {...props} state="done" number={1} title="Lesson 1" onPress={onPress} />,
    );
    await userEvent.press(screen.getByRole('button', { name: 'Lesson 1, Lesson 1, done' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('the current lamp shows "Start"', async () => {
    await render(
      <RoadLamp {...props} state="current" number={2} title="Lesson 2" onPress={() => {}} />,
    );
    expect(
      screen.getByRole('button', { name: 'Lesson 2, Lesson 2, current lesson' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Start · 2')).toBeOnTheScreen();
  });

  it('a locked lamp is announced as not yet open and cannot be activated', async () => {
    const onPress = jest.fn();
    await render(
      <RoadLamp {...props} state="locked" number={3} title="Lesson 3" onPress={onPress} />,
    );
    const lamp = screen.getByRole('button', { name: 'Lesson 3, Lesson 3, not yet open' });
    expect(lamp).toBeDisabled();
    await userEvent.press(lamp);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('a milestone says it ends the level', async () => {
    await render(<RoadLamp {...props} state="locked" last number={4} title="Level 1" />);
    expect(
      screen.getByLabelText('Lesson 4, Level 1, not yet open, end of level'),
    ).toBeOnTheScreen();
  });
});

describe('ProgressRing text', () => {
  // The ring is one image for screen readers; its inner text is hidden from them.
  const hidden = { includeHiddenElements: true };
  it('R10: under and at the goal reads "of 10 min", over the goal just "36 min"', async () => {
    const view = await render(<ProgressRing minutes={6} goal={10} />);
    expect(screen.getByText('6', hidden)).toBeOnTheScreen();
    expect(screen.getByText('of 10 min', hidden)).toBeOnTheScreen();
    await view.rerender(<ProgressRing minutes={10} goal={10} />);
    expect(screen.getByText('of 10 min', hidden)).toBeOnTheScreen();
    await view.rerender(<ProgressRing minutes={36} goal={10} />);
    expect(screen.getByText('36', hidden)).toBeOnTheScreen();
    expect(screen.getByText('min', hidden)).toBeOnTheScreen();
    expect(screen.queryByText(/of 10/, hidden)).toBeNull();
    // The screen reader still hears the whole sentence.
    expect(screen.getByLabelText('36 of 10 min today. Goal met')).toBeOnTheScreen();
    expect(ringCaption(36, 10)).toEqual({ key: 'ui.ringUnit' });
    expect(ringCaption(10, 10)).toEqual({ key: 'ui.ringOf', goal: 10 });
    expect(ringCaption(0, 0)).toEqual({ key: 'ui.ringOf', goal: 0 });
  });

  it('AGENTS #8: the text box fits inside the ring with clear space, even at the largest text', async () => {
    // Its corners stay inside the hole, less the clearance, at the largest allowed text.
    const corner = Math.hypot(RING_TEXT_WIDTH / 2, RING_TEXT_HEIGHT / 2);
    expect(corner).toBeLessThanOrEqual(RING_HOLE / 2 - RING_TEXT_CLEARANCE);
    const spy = jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({
      width: 320,
      height: 640,
      scale: 2,
      fontScale: 2,
    });
    try {
      for (const [minutes, goal] of [
        [999, 120],
        [5, 120],
      ] as const) {
        const view = await render(<ProgressRing minutes={minutes} goal={goal} />);
        for (const line of screen.getAllByText(/./, { includeHiddenElements: true })) {
          // Long lines shrink to fit on one line; none grows past the ring's cap.
          expect(line.props.numberOfLines).toBe(1);
          expect(line.props.adjustsFontSizeToFit).toBe(true);
          expect(line.props.maxFontSizeMultiplier).toBe(RING_MAX_FONT_SCALE);
        }
        expect(
          screen.getByTestId('progress-ring-text', { includeHiddenElements: true }),
        ).toHaveStyle({
          width: RING_TEXT_WIDTH,
        });
        await view.unmount();
      }
    } finally {
      spy.mockRestore();
    }
  });
});
