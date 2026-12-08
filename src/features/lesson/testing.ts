import type { LessonEntry } from '@/content/loader';
import { fakeLesson } from '@/content/fixtures';
import { LessonSchema } from '@/content/schema';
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

/** Moments without haptics, always the first hero line. */
export const quietMoments = createMoments({
  haptics: { selection: () => {}, success: () => {}, warning: () => {}, light: () => {} },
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
