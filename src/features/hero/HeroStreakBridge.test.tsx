import { fireEvent, render, screen } from '@testing-library/react-native';

import { today } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';
import { flameHeight } from '@/ui/hero/flame';
import { resetHeroFlameMemory } from '@/ui/hero/HeroStreak';

import { LessonPlayer } from '../lesson/LessonPlayer';
import { fakeEntry, quietMoments } from '../lesson/testing';
import { HeroStreakBridge } from './HeroStreakBridge';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

const hidden = { includeHiddenElements: true } as const;
const flameId = (from: number, to: number) =>
  `hero-flame-${Math.round(flameHeight(from))}-${Math.round(flameHeight(to))}`;

async function answer(text: string) {
  await fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${text},`) }));
  await fireEvent.press(screen.getByRole('button', { name: 'Check' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
}

describe('the streak moment on the Complete screen (D36)', () => {
  beforeEach(() => {
    resetHeroFlameMemory();
    useSettings.setState(DEFAULT_SETTINGS); // goal: 10 minutes
    useAccount.setState({ ...SIGNED_OUT });
    // 8 minutes already today: this 4-minute lesson meets the goal and starts the streak.
    const date = today();
    useProgress.setState({
      results: [
        fakeResult({ clientResultId: 'a', lessonId: 'fc-1-02', localDate: date }),
        fakeResult({ clientResultId: 'b', lessonId: 'fc-1-03', localDate: date }),
      ],
    });
  });

  it('D36: finishing a lesson that adds a streak day grows the flame from the old size', async () => {
    await render(
      <HeroStreakBridge>
        <LessonPlayer
          entry={fakeEntry()}
          onExit={jest.fn()}
          random={() => 0}
          moments={quietMoments}
        />
      </HeroStreakBridge>,
    );
    expect(screen.getByTestId(flameId(0, 0), hidden)).toBeOnTheScreen(); // the intro's hero
    await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
    for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) await answer(text);

    expect(screen.getByLabelText('Streak: 1 day')).toBeOnTheScreen();
    expect(screen.getByTestId(flameId(0, 1), hidden)).toBeOnTheScreen();
  });
});
