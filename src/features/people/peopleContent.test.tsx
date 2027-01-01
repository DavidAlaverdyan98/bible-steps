import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { jsonPaths } from '../../../scripts/content-files';
import { env } from '@/config/env';
import { bundledLessons } from '@/content/generated/bundled';
import { setDownloadedLessons } from '@/content/loader';
import type { ManifestEntry } from '@/content/packFormat';
import { PEOPLE } from '@/content/peopleData';
import { LessonSchema } from '@/content/schema';
import { i18n } from '@/i18n';
import { usePacks } from '@/state/packs';
import { usePeople } from '@/state/people';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';

import { CoursesScreen } from '../courses/CoursesScreen';
import { completionFor } from '../milestones/completion';
import { PeopleScreen } from './PeopleScreen';

/* D98 with the real content/people.json and the real People of the Bible lessons, whatever the
   latest import holds: people without lessons (if any) are hidden everywhere, and nothing here
   changes when a person gets lessons. That a person with no lessons is hidden is tested with the
   sample people in people.test.tsx, so these tests hold whether or not anyone is still empty. */

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

const withLessons = PEOPLE.filter((p) => p.lessons.length > 0);
const without = PEOPLE.filter((p) => p.lessons.length === 0);

/** Simulate a complete set of private downloads, including Adam and Eve. */
const packLessons = jsonPaths('content/courses/bible-people')
  .filter((p) => !p.endsWith('/course.json'))
  .map((p) =>
    LessonSchema.parse(JSON.parse(readFileSync(join(__dirname, '..', '..', '..', p), 'utf8'))),
  )
  .filter((l) => l.position > 1);

const manifestFor = (level: number): ManifestEntry => ({
  course: 'bible-people',
  lang: 'en',
  level,
  version: 1,
  sha256: 'a'.repeat(64),
  path: `packs/bible-people-${level}.json`,
  lessons: 1,
  bytes: 1000,
  title: { en: 'x', hy: 'x', ru: 'x' },
});

function PeoplePage() {
  return <PeopleScreen people={usePeople()} onOpenPerson={jest.fn()} onBack={jest.fn()} />;
}

describe('People of the Bible with the real content (D98)', () => {
  beforeEach(() => {
    Object.assign(env, { contentChannel: 'development' });
    useProgress.setState({ results: [] });
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true, activeCourses: [] });
    usePacks.setState({ known: [] });
    setDownloadedLessons([]);
  });
  afterAll(() => setDownloadedLessons([]));

  it('D98: people.json passes its check and lists all 36 people', () => {
    expect(PEOPLE).toHaveLength(36);
  });

  it('D108: offline, every hero lists all lessons: the first free, the rest titled with a lock and no body', async () => {
    const shown = (await renderHook(() => usePeople())).result.current;
    expect(shown.map((v) => v.person.id)).toEqual(withLessons.map((p) => p.id));
    for (const view of shown) {
      expect(view.lessons.map((l) => l.lessonId)).toEqual(view.person.lessons);
      const [first, ...paid] = view.lessons;
      expect(first?.entry).not.toBeNull();
      expect(first?.state).toBe('open');
      for (const row of paid) {
        expect([row.state, row.entry]).toEqual(['paid', null]);
        expect(row.title.length).toBeGreaterThan(0);
      }
    }
    expect(completionFor({ course: 'bible-people', id: 'pp-1-01', lang: 'en' })).toBeNull();
  });

  it('D98: a person with no lessons stays hidden, even if a pack for their level is listed', async () => {
    usePacks.setState({ known: PEOPLE.map((p) => manifestFor(p.order)) });
    const shown = (await renderHook(() => usePeople())).result.current;
    expect(shown.map((p) => p.person.id)).toEqual(withLessons.map((p) => p.id));
    for (const view of shown) {
      // Related people and suggestions come from this list, so the hidden never appear there.
      expect(without.map((p) => p.id)).not.toContain(view.person.id);
    }
  });

  it("D98: once downloaded, each person's lessons are on their page, the first one open", async () => {
    setDownloadedLessons(packLessons);
    const shown = (await renderHook(() => usePeople())).result.current;
    for (const p of withLessons) {
      const view = shown.find((v) => v.person.id === p.id);
      expect(view?.lessons.map((l) => l.lessonId)).toEqual(p.lessons);
      expect(view?.lessons.map((l) => l.state)).toEqual(
        p.lessons.map((_, i) => (i === 0 ? 'open' : 'locked')),
      );
    }
  });

  it('D98: the folder counts only people with lessons', async () => {
    setDownloadedLessons(packLessons);
    const onOpenPeople = jest.fn();
    await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={onOpenPeople} />);
    expect(
      screen.getByText(i18n.t('people.count', { count: withLessons.length })),
    ).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: i18n.t('people.openLabel') }));
    expect(onOpenPeople).toHaveBeenCalled();
  });

  it('D108: 36 heroes, 852 draft lessons in hy/en/ru, exactly 36 free and 816 paid in each', () => {
    expect(PEOPLE).toHaveLength(36);
    const listedIds = PEOPLE.flatMap((p) => p.lessons).sort();
    expect(listedIds).toHaveLength(852);
    for (const lang of ['hy', 'en', 'ru'] as const) {
      const files = jsonPaths(`content/courses/bible-people/${lang}`);
      expect(files).toHaveLength(852);
      const parsed = files.map((p) =>
        LessonSchema.parse(JSON.parse(readFileSync(join(__dirname, '..', '..', '..', p), 'utf8'))),
      );
      expect(parsed.map((l) => l.id).sort()).toEqual(listedIds);
      expect(parsed.every((l) => l.status === 'draft')).toBe(true);
      expect(packLessons.filter((l) => l.lang === lang)).toHaveLength(816);
    }
    // D108: every hero contributes only position one, regardless of level.
    const bundledPeople = bundledLessons
      .map((l) => LessonSchema.parse(l))
      .filter((l) => l.course === 'bible-people');
    expect(bundledPeople.every((l) => l.position === 1)).toBe(true);
    for (const lang of ['hy', 'en', 'ru']) {
      expect(
        bundledPeople
          .filter((l) => l.lang === lang)
          .map((l) => l.id)
          .sort(),
      ).toEqual(withLessons.map((p) => p.lessons[0]).sort());
    }
  });

  it('D98: the list shows only people with lessons', async () => {
    setDownloadedLessons(packLessons);
    await render(<PeoplePage />);
    const shown = (p: (typeof PEOPLE)[number]) =>
      screen.queryByText(p.name.en) ??
      screen.queryByText(p.name.hy) ??
      screen.queryByText(p.name.ru);
    for (const p of withLessons) expect(shown(p)).toBeOnTheScreen();
    for (const p of without) expect(shown(p)).toBeNull();
  });
});
