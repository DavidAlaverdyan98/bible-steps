import { fireEvent, render, screen } from '@testing-library/react-native';

import { getLessons, type LessonEntry } from '@/content/loader';
import type { Exercise } from '@/domain/types.ts';
import { createMoments } from '@/lib/moments';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import { SheetHost } from '@/ui/SheetHost';

import { useRoadReveal } from '../home/useRoadReveal';

import { LessonPlayer, LessonUnavailable } from './LessonPlayer';
import { allText, answerRight, fakeEntry, quietMoments, resetTestClock, takeTime } from './testing';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

/** The R14 pattern from the content validator: chapter and verse numbers such as 2:1. */
const VERSE_NUMBER = /\d+\s*[:։.]\s*\d+/;
const seen: string[] = [];
const remember = () => seen.push(...allText(screen.toJSON() as Parameters<typeof allText>[0]));

const press = async (name: string | RegExp, role: 'button' | 'radio' = 'button') => {
  remember();
  await fireEvent.press(screen.getByRole(role, { name }));
};
const pick = (text: string) => press(new RegExp(`^${text},`), 'radio');

async function play(entry: LessonEntry = fakeEntry(), onExit = jest.fn()) {
  await render(
    <LessonPlayer entry={entry} onExit={onExit} random={() => 0} moments={quietMoments} />,
  );
  return onExit;
}

/** Answers the exercise on screen: Check, then Continue or Got it. */
async function answerWith(text: string, action = 'Continue') {
  await pick(text);
  await press('Check');
  remember();
  await press(action);
}

describe('LessonPlayer', () => {
  beforeEach(() => {
    seen.length = 0;
    useProgress.setState({ results: [] });
    useSettings.setState(DEFAULT_SETTINGS);
    useAccount.setState({ ...SIGNED_OUT });
  });
  afterEach(() => resetTestClock());

  it.each([
    ['Beta', 'Continue'],
    ['Alpha', 'Got it'],
  ] as const)(
    'D88: %s feedback and the next answer work before animation timers run',
    async (option, action) => {
      jest.useFakeTimers();
      try {
        await render(
          <SheetHost>
            <LessonPlayer
              entry={fakeEntry()}
              onExit={jest.fn()}
              random={() => 0}
              moments={quietMoments}
            />
          </SheetHost>,
        );
        await press('Start');
        await answerWith(option, action);
        await pick('True');
        expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
      } finally {
        jest.useRealTimers();
      }
    },
  );

  it('R15, R16, D26: one wrong answer comes back at the end; exactly one result is saved', async () => {
    await play();
    expect(screen.getByText('A fake lesson')).toBeOnTheScreen();
    await press('Start');

    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    await pick('Alpha'); // wrong: Beta is right
    await press('Check');
    expect(screen.getByText('Not quite')).toBeOnTheScreen();
    expect(screen.getByText("Close! Here's the answer.")).toBeOnTheScreen();
    expect(screen.getByText('Beta is the fake answer.')).toBeOnTheScreen();
    expect(screen.getByText('This one comes back at the end of the lesson.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Correct answer' })).toBeOnTheScreen();
    expect(screen.getByTestId('hero-oops', { includeHiddenElements: true })).toBeOnTheScreen();
    await press('Got it');

    await answerWith('True');
    await answerWith('Red');
    await answerWith('False');
    await answerWith('Three');
    expect(screen.getByText('Fake prompt one?')).toBeOnTheScreen(); // back at the end
    takeTime(); // a real pace (R30): the result counts
    await pick('Beta');
    await press('Check');
    expect(screen.getByText('Correct!')).toBeOnTheScreen();
    expect(screen.getByTestId('hero-happy', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByTestId('hero-cheer', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByText('You got it!')).toBeOnTheScreen();
    await press('Continue');

    expect(screen.getByLabelText('+4 minutes')).toBeOnTheScreen();
    expect(screen.getByText('A fake question?')).toBeOnTheScreen();
    const { results } = useProgress.getState();
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      lessonId: 'fc-1-01',
      courseId: 'fake-course',
      estMinutes: 4,
      exerciseCount: 5,
      mistakes: 1,
      wrongExerciseIds: ['fc-1-01-e1'],
      isRepeat: false,
      sync: 'local',
    });
  });

  it('D9: finishing a lesson again is saved as a repeat', async () => {
    const onExit = await play();
    await press('Start');
    for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) await answerWith(text);
    await press('Continue');
    expect(onExit).toHaveBeenCalled();
    await play();
    await press('Start');
    for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) await answerWith(text);
    expect(useProgress.getState().results.map((r) => r.isRepeat)).toEqual([false, true]);
  });

  it('D9, D63: a lesson kept from another account is not counted as a repeat here', async () => {
    useAccount.setState({ ...SIGNED_OUT, userId: 'user-b', consent: 'none' });
    useProgress.setState({
      results: [fakeResult({ courseId: 'fake-course', lessonId: 'fc-1-01', owner: 'user-a' })],
    });
    await play();
    await press('Start');
    for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) await answerWith(text);
    expect(useProgress.getState().results.map((r) => r.isRepeat)).toEqual([false, false]);
  });

  it('D38: "Three in a row!" after three right answers', async () => {
    await play();
    await press('Start');
    await answerWith('Beta');
    await answerWith('True');
    await pick('Red');
    await press('Check');
    expect(screen.getByText('Three in a row!')).toBeOnTheScreen();
  });

  it('D71, D73: S09 plays one sound per screen in priority order (streak > goal met > lesson complete)', async () => {
    const played: string[] = [];
    const tracked = createMoments({
      haptics: { selection: () => {}, success: () => {}, warning: () => {}, light: () => {} },
      sounds: { play: (name) => played.push(name) },
      soundEnabled: () => true,
      random: () => 0,
      later: () => {},
    });
    const finishOnce = async () => {
      played.length = 0;
      await render(
        <LessonPlayer entry={fakeEntry()} onExit={jest.fn()} random={() => 0} moments={tracked} />,
      );
      await press('Start');
      takeTime(); // a real pace (R30): the result counts
      for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) await answerWith(text);
    };

    // 1st lesson today (0 -> 4 min, streak 0 -> 1): streakExtended plays `streak` once.
    await finishOnce();
    expect(
      played.filter((s) => s === 'streak' || s === 'goalMet' || s === 'lessonComplete'),
    ).toEqual(['streak']);
    expect(screen.getByText('Another day on the path!')).toBeOnTheScreen();
    await screen.unmount();

    // 2nd lesson today (4 -> 8 min, goal 10 unmet, streak already 1): lessonComplete.
    await finishOnce();
    expect(
      played.filter((s) => s === 'streak' || s === 'goalMet' || s === 'lessonComplete'),
    ).toEqual(['lessonComplete']);
    expect(screen.getByText('Great work. 4 minutes well spent.')).toBeOnTheScreen();
    await screen.unmount();

    // 3rd lesson today (8 -> 12 min >= 10): goalMet cheers + plays its own cue once (D91).
    await finishOnce();
    expect(
      played.filter((s) => s === 'streak' || s === 'goalMet' || s === 'lessonComplete'),
    ).toEqual(['goalMet']);
    expect(screen.getByText('Goal met. See you tomorrow!')).toBeOnTheScreen();
  });

  it('R30, D71: a lesson played too quickly plays no streak celebration and says why', async () => {
    const played: string[] = [];
    const tracked = createMoments({
      haptics: { selection: () => {}, success: () => {}, warning: () => {}, light: () => {} },
      sounds: { play: (name) => played.push(name) },
      soundEnabled: () => true,
      random: () => 0,
      later: () => {},
    });
    await render(
      <LessonPlayer entry={fakeEntry()} onExit={jest.fn()} random={() => 0} moments={tracked} />,
    );
    await press('Start');
    // No takeTime: 5 exercises in a few milliseconds, under the 25 seconds needed.
    for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) await answerWith(text);
    expect(played.filter((s) => s === 'streak' || s === 'goalMet')).toEqual([]);
    expect(screen.getByText(/It was very quick, so it doesn't count/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Streak: 0 days')).toBeOnTheScreen();
    expect(screen.queryByLabelText('+4 minutes')).toBeNull();
    // Still finished: the result is saved and unlocks the next lesson.
    expect(useProgress.getState().results).toHaveLength(1);
  });

  it('D95: a lesson in test mode is labelled and saves nothing, however it is played', async () => {
    useRoadReveal.setState({ pending: null });
    takeTime();
    await render(
      <LessonPlayer
        entry={fakeEntry()}
        testMode
        onExit={jest.fn()}
        random={() => 0}
        moments={quietMoments}
      />,
    );
    expect(screen.getByText('Test mode')).toBeOnTheScreen();
    await press('Start');
    for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) await answerWith(text);
    expect(screen.getByText('Nothing was saved, and nothing counts for today.')).toBeOnTheScreen();
    expect(screen.getByText('Test mode')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^\+\d+ minutes?$/)).toBeNull();
    // No result: no progress, minutes, streak, Practice items, challenge points or sync.
    expect(useProgress.getState().results).toEqual([]);
    expect(useRoadReveal.getState().pending).toBeNull();
  });

  it('D95: the same lesson outside test mode saves its result as usual', async () => {
    takeTime();
    await play();
    expect(screen.queryByText('Test mode')).toBeNull();
    await press('Start');
    for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) await answerWith(text);
    expect(useProgress.getState().results).toHaveLength(1);
  });

  it('D31: leaving mid-lesson asks first and saves nothing', async () => {
    const onExit = await play();
    await press('Start');
    await answerWith('Beta');
    await press('Close the lesson');
    expect(screen.getByText("This lesson's progress won't be saved.")).toBeOnTheScreen();
    await press('Stay');
    expect(onExit).not.toHaveBeenCalled();
    await press('Close the lesson');
    await press('Leave');
    expect(onExit).toHaveBeenCalledTimes(1);
    await screen.unmount();
    expect(useProgress.getState().results).toEqual([]);
  });

  it('R23, D32: the intro shows Draft and Not translated yet badges', async () => {
    await play(fakeEntry({ isDraft: true, isFallbackLanguage: true }));
    expect(screen.getByText('Draft')).toBeOnTheScreen();
    expect(screen.getByText('Not translated yet')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Read the passage' })).toBeOnTheScreen();
  });

  it('R14: no chapter and verse numbers anywhere during a whole lesson', async () => {
    // The fixture's passage reference is chapter 2, verses 1-5: it must never reach the screen.
    await play();
    await press('Start');
    await answerWith('Alpha', 'Got it');
    for (const text of ['True', 'Red', 'False', 'Three', 'Beta']) await answerWith(text);
    remember();
    expect(seen.length).toBeGreaterThan(20);
    expect(seen.filter((s) => VERSE_NUMBER.test(s))).toEqual([]);
  });

  // The app's own strings are checked in both languages by the content validator (rules.test.ts);
  // here the lesson text of each language is played on screen.
  it.each(['en', 'hy'] as const)(
    'R14: no chapter and verse numbers in the bundled Simple Bible lessons (%s)',
    async (lang) => {
      const lessons = getLessons('simple-bible', lang, 'development');
      if (!lessons.ok) throw new Error('bundle');
      for (const entry of lessons.value) {
        useProgress.setState({ results: [] });
        await play(entry);
        await press('Start');
        // Every exercise type, each answered right; the text on screen is remembered as it goes.
        const exercises: readonly Exercise[] = entry.lesson.exercises;
        for (const exercise of exercises) {
          remember();
          await answerRight(exercise, remember);
        }
        remember();
        expect(entry.lesson.lang).toBe(lang);
        expect(useProgress.getState().results).toHaveLength(1);
        await screen.unmount();
      }
      expect(seen.filter((s) => VERSE_NUMBER.test(s))).toEqual([]);
    },
  );

  it('a lesson that is not available offers the way back Home', async () => {
    const onHome = jest.fn();
    await render(<LessonUnavailable onHome={onHome} />);
    expect(screen.getByText("This lesson isn't available.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to Home' }));
    expect(onHome).toHaveBeenCalled();
  });
});
