import { fireEvent, render, screen } from '@testing-library/react-native';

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
});
