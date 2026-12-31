import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { MatchPairs } from '@/domain/types.ts';

import { MatchPairsExercise } from './MatchPairsExercise';

const exercise: MatchPairs = {
  id: 'mp-1',
  type: 'match_pairs',
  prompt: 'Match each animal with a word.',
  pairs: [
    { left: 'Ant', right: 'Small' },
    { left: 'Elephant', right: 'Big' },
  ],
  explain: 'Made-up pairs.',
};

describe('MatchPairsExercise', () => {
  it('D37: tapping a left tile while a wrong pair is flashing does not play onSelect', async () => {
    jest.useFakeTimers();
    const onSelect = jest.fn();
    const onMismatch = jest.fn();
    try {
      await render(
        <MatchPairsExercise
          exercise={exercise}
          order={[0, 1]}
          checked={false}
          onAnswer={jest.fn()}
          onSelect={onSelect}
          onMismatch={onMismatch}
        />,
      );
      await fireEvent.press(screen.getByRole('button', { name: /^Ant,/ }));
      expect(onSelect).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByRole('button', { name: /^Big,/ }));
      expect(onMismatch).toHaveBeenCalledTimes(1);
      // Ignored left tap while wrong pair is flashing must not fire onSelect.
      await fireEvent.press(screen.getByRole('button', { name: /^Elephant,/ }));
      expect(onSelect).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('S08, D26: after Check a pair whose first try was wrong is marked wrong, the others right', async () => {
    jest.useFakeTimers();
    try {
      const props = {
        exercise,
        order: [0, 1],
        onAnswer: jest.fn(),
        onSelect: jest.fn(),
        onMismatch: jest.fn(),
      };
      const view = await render(<MatchPairsExercise {...props} checked={false} />);
      // Ant first tries Big (wrong), then Small; Elephant gets Big at once.
      await fireEvent.press(screen.getByRole('button', { name: /^Ant,/ }));
      await fireEvent.press(screen.getByRole('button', { name: /^Big,/ }));
      await act(() => jest.runOnlyPendingTimers());
      await fireEvent.press(screen.getByRole('button', { name: /^Ant,/ }));
      await fireEvent.press(screen.getByRole('button', { name: /^Small,/ }));
      await fireEvent.press(screen.getByRole('button', { name: /^Elephant,/ }));
      await fireEvent.press(screen.getByRole('button', { name: /^Big,/ }));
      await view.rerender(<MatchPairsExercise {...props} checked />);
      expect(
        screen.getByRole('button', { name: 'Ant, matched with Small, first try was wrong' }),
      ).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Elephant, matched with Big' })).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });
});
