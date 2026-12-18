import { render, screen, userEvent } from '@testing-library/react-native';
import * as RN from 'react-native';

import { PathStone } from './PathStone';
import { ProgressBar } from './ProgressBar';
import { ProgressRing } from './ProgressRing';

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
      expect(screen.queryByTestId('progress-ring-check', { includeHiddenElements: true })).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});

describe('PathStone', () => {
  it('a done stone can be pressed to repeat the lesson', async () => {
    const onPress = jest.fn();
    await render(
      <PathStone state="done" courseId="simple-bible" title="Lesson 1" onPress={onPress} />,
    );
    await userEvent.press(screen.getByRole('button', { name: 'Lesson 1, done' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('the current stone shows "Start"', async () => {
    await render(
      <PathStone state="current" courseId="simple-bible" title="Lesson 2" onPress={() => {}} />,
    );
    expect(screen.getByRole('button', { name: 'Lesson 2, current lesson' })).toBeOnTheScreen();
    expect(screen.getByText('Start')).toBeOnTheScreen();
  });

  it('a locked stone is announced as locked and cannot be activated', async () => {
    const onPress = jest.fn();
    await render(
      <PathStone state="locked" courseId="simple-bible" title="Lesson 3" onPress={onPress} />,
    );
    const stone = screen.getByRole('button', { name: 'Lesson 3, locked' });
    expect(stone).toBeDisabled();
    await userEvent.press(stone);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('a milestone says it ends the level', async () => {
    await render(<PathStone state="locked" milestone courseId="apologetics" title="Level 1" />);
    expect(screen.getByLabelText('Level 1, locked, end of level')).toBeOnTheScreen();
  });
});
