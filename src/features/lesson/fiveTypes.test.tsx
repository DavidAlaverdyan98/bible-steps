import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AccessibilityInfo } from 'react-native';

import type { Exercise } from '@/domain/types.ts';
import { i18n, setUiLanguage } from '@/i18n';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { motion } from '@/ui/tokens';

import { LessonPlayer } from './LessonPlayer';
import { fiveTypeEntry, quietMoments } from './testing';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tap = (name: string | RegExp, role: 'button' | 'radio' = 'button') =>
  fireEvent.press(screen.getByRole(role, { name }));
/** An option or tile, by the text its label starts with. */
const item = (text: string, role: 'button' | 'radio' = 'button') =>
  tap(new RegExp(`^${escape(text)},`), role);
const check = () => tap(i18n.t('common.check'));
const next = () => tap(i18n.t('common.continue'));

/** Gives the right answer to any of the five types. */
async function answerRight(exercise: Exercise) {
  switch (exercise.type) {
    case 'multiple_choice':
    case 'fill_gap':
      await item(exercise.options[exercise.answer] ?? '', 'radio');
      break;
    case 'true_false':
      await item(i18n.t(exercise.answer ? 'lesson.true' : 'lesson.false'), 'radio');
      break;
    case 'match_pairs':
      for (const pair of exercise.pairs) {
        await item(pair.left);
        await item(pair.right);
      }
      break;
    case 'order_events':
      for (const text of exercise.items) await item(text);
      break;
  }
  await check();
  await next();
}

async function play() {
  const entry = fiveTypeEntry();
  await render(
    <LessonPlayer entry={entry} onExit={() => {}} random={() => 0} moments={quietMoments} />,
  );
  await tap(i18n.t('lesson.start'));
  return entry.lesson.exercises;
}

describe('a lesson with all five exercise types (R15)', () => {
  beforeEach(() => {
    useProgress.setState({ results: [] });
    useSettings.setState(DEFAULT_SETTINGS);
    useAccount.setState({ ...SIGNED_OUT });
  });
  afterEach(() => setUiLanguage('en'));

  it.each(['en', 'hy'] as const)(
    'R15: all five answered right finish the lesson (%s)',
    async (lang) => {
      setUiLanguage(lang);
      for (const exercise of await play()) await answerRight(exercise);
      const [result] = useProgress.getState().results;
      expect(result).toMatchObject({ exerciseCount: 5, mistakes: 0 });
    },
  );

  it('R15, D91: right pairs chime and placements click, including the gap', async () => {
    const select = jest.spyOn(quietMoments, 'select');
    try {
      for (const exercise of await play()) await answerRight(exercise);
      expect(select.mock.calls.map(([cue]) => cue ?? 'tap')).toEqual([
        'tap',
        'tap',
        'tap',
        'match',
        'tap',
        'match',
        'tap',
        'match',
        'place',
        'place',
        'place',
        'place',
      ]);
    } finally {
      select.mockRestore();
    }
  });

  it('R15, D26: a wrong pair and a wrong order are graded wrong, show the right answer and come back', async () => {
    jest.useFakeTimers();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    try {
      const [mc, tf, pairs, order, gap] = await play();
      if (!mc || !tf || !pairs || !order || !gap) throw new Error('fixture');
      await answerRight(mc);
      await answerRight(tf);

      // Match pairs: Check waits until every pair is matched.
      expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
      await item('Ant');
      expect(screen.getByRole('button', { name: /^Ant,/ })).toBeSelected();
      await item('Big'); // wrong partner: shown, then cleared
      expect(announce).toHaveBeenCalledWith('Not a pair. Try again.');
      expect(screen.getByRole('button', { name: /^Ant,/ })).not.toBeSelected();
      await act(() => jest.advanceTimersByTime(motion.mismatchShow));
      for (const [left, right] of [
        ['Ant', 'Small'],
        ['Elephant', 'Big'],
        ['Owl', 'Night'],
      ] as const) {
        await item(left);
        await item(right);
      }
      expect(screen.getByRole('button', { name: 'Ant, matched with Small' })).toBeDisabled();
      await check();
      expect(screen.getByText('Not quite')).toBeOnTheScreen();
      expect(screen.getByText(/Ant: Small; Elephant: Big; Owl: Night/)).toBeOnTheScreen();
      await tap(i18n.t('lesson.gotIt'));

      // Put in order: tap a placed item to take it back; a wrong order is wrong.
      await item('Go to school');
      await tap('1. Go to school');
      expect(screen.queryByRole('button', { name: /^1\./ })).toBeNull();
      for (const text of ['Eat breakfast', 'Wake up', 'Go to school']) await item(text);
      await check();
      expect(screen.getByRole('button', { name: '1. Eat breakfast, wrong place' })).toBeDisabled();
      expect(
        screen.getByRole('button', { name: '3. Go to school, right place' }),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(/1\. Wake up; 2\. Eat breakfast; 3\. Go to school/),
      ).toBeOnTheScreen();
      await tap(i18n.t('lesson.gotIt'));

      // Fill the gap: the chosen word fills the gap; a wrong word shows the whole sentence.
      expect(screen.getByLabelText('Sentence: Grass is blank in spring.')).toBeOnTheScreen();
      await item('red', 'radio');
      expect(screen.getByLabelText('Sentence: Grass is red in spring.')).toBeOnTheScreen();
      await check();
      expect(screen.getByText(/Grass is green in spring\./)).toBeOnTheScreen();
      await tap(i18n.t('lesson.gotIt'));

      // The three wrong ones come back at the end.
      for (const exercise of [pairs, order, gap]) await answerRight(exercise);
      expect(useProgress.getState().results[0]).toMatchObject({
        exerciseCount: 5,
        mistakes: 3,
        wrongExerciseIds: [pairs.id, order.id, gap.id],
      });
    } finally {
      jest.useRealTimers();
      announce.mockRestore();
    }
  });
});
