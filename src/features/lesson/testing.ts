import { fireEvent, screen } from '@testing-library/react-native';

import type { LessonEntry } from '@/content/loader';
import { fakeLesson } from '@/content/fixtures';
import { LessonSchema } from '@/content/schema';
import type { Exercise } from '@/domain/types.ts';
import { i18n } from '@/i18n';
import { setClockForTests } from '@/lib/clock';
import { createMoments } from '@/lib/moments';

/* Test helpers for the lesson player. Made-up text only, never Scripture. */

export const fakeExercises = (id: string) => [
  {
    id: `${id}-e1`,
    type: 'multiple_choice',
    prompt: 'Fake prompt one?',
    options: ['Alpha', 'Beta', 'Gamma'],
    answer: 1,
    explain: 'Beta is the fake answer.',
  },
  {
    id: `${id}-e2`,
    type: 'true_false',
    statement: 'Fake statement two.',
    answer: true,
    explain: 'True in this test.',
  },
  {
    id: `${id}-e3`,
    type: 'multiple_choice',
    prompt: 'Fake prompt three?',
    options: ['Red', 'Blue'],
    answer: 0,
    explain: 'Red, for the test.',
  },
  {
    id: `${id}-e4`,
    type: 'true_false',
    statement: 'Fake statement four.',
    answer: false,
    explain: 'False in this test.',
  },
  {
    id: `${id}-e5`,
    type: 'multiple_choice',
    prompt: 'Fake prompt five?',
    options: ['One', 'Two', 'Three'],
    answer: 2,
    explain: 'Three, for the test.',
  },
];

export function fakeEntry(overrides: Partial<LessonEntry> = {}): LessonEntry {
  return {
    lesson: LessonSchema.parse(fakeLesson({ exercises: fakeExercises('fc-1-01') })),
    isDraft: true,
    isFallbackLanguage: false,
    ...overrides,
  };
}

/** Moments without haptics or sounds, always the first hero line. */
export const quietMoments = createMoments({
  haptics: { selection: () => {}, success: () => {}, warning: () => {}, light: () => {} },
  sounds: { play: () => {} },
  soundEnabled: () => false,
  random: () => 0,
  later: () => {},
});

/** The shape of `screen.toJSON()`: host elements with props and children. */
type Node = { props: Record<string, unknown>; children: (Node | string)[] | null };

/** Every string a user or a screen reader could meet in the rendered tree. */
export function allText(root: Node | Node[] | null): string[] {
  const out: string[] = [];
  const visit = (node: Node | string) => {
    if (typeof node === 'string') return void out.push(node);
    for (const key of ['accessibilityLabel', 'accessibilityHint']) {
      const v = node.props[key];
      if (typeof v === 'string') out.push(v);
    }
    node.children?.forEach(visit);
  };
  (Array.isArray(root) ? root : root ? [root] : []).forEach(visit);
  return out;
}

/** A made-up lesson with all five exercise types (R15), never Scripture. */
export const fiveTypeExercises = (id: string) => [
  {
    id: `${id}-e1`,
    type: 'multiple_choice',
    prompt: 'Which colour is the fake sky?',
    options: ['Green', 'Blue'],
    answer: 1,
    explain: 'Blue, in this test.',
  },
  {
    id: `${id}-e2`,
    type: 'true_false',
    statement: 'Ants are small.',
    answer: true,
    explain: 'True in this test.',
  },
  {
    id: `${id}-e3`,
    type: 'match_pairs',
    prompt: 'Match each animal with a word.',
    pairs: [
      { left: 'Ant', right: 'Small' },
      { left: 'Elephant', right: 'Big' },
      { left: 'Owl', right: 'Night' },
    ],
    explain: 'Made-up pairs for the test.',
  },
  {
    id: `${id}-e4`,
    type: 'order_events',
    prompt: 'Put the morning in order.',
    items: ['Wake up', 'Eat breakfast', 'Go to school'],
    explain: 'A made-up morning.',
  },
  {
    id: `${id}-e5`,
    type: 'fill_gap',
    text: 'Grass is ___ in spring.',
    options: ['green', 'red', 'blue'],
    answer: 0,
    explain: 'Green, for the test.',
  },
];

export function fiveTypeEntry(): LessonEntry {
  return fakeEntry({
    lesson: LessonSchema.parse(fakeLesson({ exercises: fiveTypeExercises('fc-1-01') })),
  });
}

let ahead = 0;

/**
 * R30, D10: the time a person really spends. Tests play a lesson in milliseconds, which the server
 * (and the phone's preview) treat as too fast; this moves the test clock on by `seconds`. Call
 * `resetTestClock` after the test.
 */
export function takeTime(seconds = 60): void {
  ahead += seconds * 1000;
  const shift = ahead;
  setClockForTests({ now: () => new Date(Date.now() + shift) });
}

/** Puts the phone's clock back after `takeTime`. */
export function resetTestClock(): void {
  ahead = 0;
  setClockForTests(null);
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tap = (name: string | RegExp, role: 'button' | 'radio' = 'button') =>
  fireEvent.press(screen.getByRole(role, { name }));
/** An option or tile, by the text its label starts with. */
const tapItem = (text: string, role: 'button' | 'radio' = 'button') =>
  tap(new RegExp(`^${escapeRegExp(text)},`), role);

/** Gives the right answer to any of the five types, then Check and Continue; `checked` runs in between. */
export async function answerRight(exercise: Exercise, checked?: () => void): Promise<void> {
  switch (exercise.type) {
    case 'multiple_choice':
    case 'fill_gap':
      await tapItem(exercise.options[exercise.answer] ?? '', 'radio');
      break;
    case 'true_false':
      await tapItem(i18n.t(exercise.answer ? 'lesson.true' : 'lesson.false'), 'radio');
      break;
    case 'match_pairs':
      for (const pair of exercise.pairs) {
        await tapItem(pair.left);
        await tapItem(pair.right);
      }
      break;
    case 'order_events':
      for (const text of exercise.items) await tapItem(text);
      break;
  }
  await tap(i18n.t('common.check'));
  checked?.();
  await tap(i18n.t('common.continue'));
}
