import { act, render, screen } from '@testing-library/react-native';

import { speed } from '@/lib/speed';

import { SpeedPanel } from './SpeedPanel';

describe('Speed card (D70)', () => {
  it('D70: says nothing was measured yet, then shows the numbers against the budgets', async () => {
    await render(<SpeedPanel />);
    expect(screen.getByText(/^Not measured yet/)).toBeOnTheScreen();

    await act(() => {
      speed.homeShown();
      speed.continuePressed();
      speed.exerciseShown();
    });
    expect(screen.getByText(/^Code start → Home: [\d,]+ ms$/)).toBeOnTheScreen();
    expect(screen.getByText(/^Continue → next exercise: last \d+ ms/)).toBeOnTheScreen();
    expect(screen.queryByText(/Not measured yet/)).toBeNull();
  });
});
