import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import * as RN from 'react-native';

import { env } from '@/config/env';
import { readerUrl } from '@/config/reader';
import { getCourse, getCourses, getLesson } from '@/content/loader';
import type { ManifestEntry } from '@/content/packFormat';
import { sampleTitle } from '@/content/testing/samplePeople';
import { localDate } from '@/domain/time.ts';
import { i18n, setUiLanguage } from '@/i18n';
import { setClockForTests } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useHeroes } from '@/state/heroes';
import { usePacks } from '@/state/packs';
import { usePeople } from '@/state/people';
import { useProgress } from '@/state/progress';
import { useDueItems } from '@/state/review';
import { useServer } from '@/state/server';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import { CoursesScreen } from '../courses/CoursesScreen';
import { useLessonEntry } from '../lesson/useLessonEntry';
import { completionFor } from '../milestones/completion';
import { PersonComplete } from '../milestones/PersonComplete';
import { PeopleFolderCard } from './PeopleFolderCard';
import { PeopleScreen } from './PeopleScreen';
import { PersonScreen } from './PersonScreen';
import { personIconColors } from '@/ui/tokens';

/* People of the Bible (D98) with the sample people of src/content/testing/samplePeople.ts until
   the real files arrive: Adam and Eve and Noah on the phone, Abraham in a pack. */

jest.mock('@/content/peopleData', () => ({
  PEOPLE: jest.requireActual<typeof import('@/content/testing/samplePeople')>(
    '@/content/testing/samplePeople',
  ).SAMPLE_PEOPLE,
}));
jest.mock('@/content/loader', () => {
  const actual = jest.requireActual<typeof import('@/content/loader')>('@/content/loader');
  const { SAMPLE_BUNDLE } = jest.requireActual<typeof import('@/content/testing/samplePeople')>(
    '@/content/testing/samplePeople',
  );
  const loader = actual.createContentLoader(SAMPLE_BUNDLE);
  return {
    ...actual,
    getCourses: loader.getCourses,
    getCourse: loader.getCourse,
    getLessons: loader.getLessons,
    getLesson: loader.getLesson,
    setDownloadedLessons: loader.setDownloaded,
  };
});
// D108: sample people, so no real outline; the D108 test below sets one.
const mockOutline = jest.fn((): unknown[] => []);
jest.mock('@/content/heroesOutline', () => ({
  heroOutline: (level: number, lang: string) =>
    (mockOutline() as { level: number; lang: string }[]).filter((e) => e.level === level && e.lang === lang),
  outlineLesson: () => null,
}));
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));

const setChannel = (contentChannel: 'development' | 'production') =>
  Object.assign(env, { contentChannel });

/** Abraham's pack (level 3) is listed in the manifest but not downloaded. */
const abrahamPack: ManifestEntry = {
  course: 'bible-people',
  lang: 'en',
  level: 3,
  version: 1,
  sha256: 'a'.repeat(64),
  path: 'packs/bible-people-3.json',
  lessons: 1,
  bytes: 1000,
  title: { en: 'Abraham and Sarah', hy: 'Աբրահամ և Սառա', ru: 'Авраам и Сарра' },
};

const done = (...lessonIds: string[]) =>
  useProgress.setState({
    results: lessonIds.map((lessonId, i) =>
      fakeResult({
        lessonId,
        courseId: 'bible-people',
        clientResultId: `3b2c7a8e-0000-4000-8000-00000000000${i}`,
        wrongExerciseIds: [],
      }),
    ),
  });

const lang = () => (i18n.language === 'hy' ? 'hy' : i18n.language === 'ru' ? 'ru' : 'en');
const title = (level: number, position: number) => sampleTitle(level, position, lang());

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };

/** Every Text on the screen: what it shows and whether it may be cut to a number of lines. */
function texts(): { shown: string; numberOfLines: unknown }[] {
  const found: { shown: string; numberOfLines: unknown }[] = [];
  const walk = (node: Node | string | null) => {
    if (!node || typeof node === 'string') return;
    if (node.type === 'Text') {
      const shown = (node.children ?? []).filter((c) => typeof c === 'string').join('');
      found.push({ shown, numberOfLines: node.props.numberOfLines });
    }
    (node.children ?? []).forEach(walk);
  };
  const root = screen.toJSON() as Node | Node[] | null;
  (Array.isArray(root) ? root : [root]).forEach(walk);
  return found;
}

function PersonPage({
  id,
  onOpenLesson = jest.fn(),
  onOpenPerson = jest.fn(),
}: {
  id: string;
  onOpenLesson?: (lessonId: string) => void;
  onOpenPerson?: (personId: string) => void;
}) {
  const people = usePeople();
  return (
    <PersonScreen
      view={people.find((p) => p.person.id === id) ?? null}
      people={people}
      onOpenLesson={onOpenLesson}
      onOpenPerson={onOpenPerson}
      onBack={jest.fn()}
    />
  );
}

function PeoplePage({ onOpenPerson = jest.fn() }: { onOpenPerson?: (id: string) => void }) {
  return <PeopleScreen people={usePeople()} onOpenPerson={onOpenPerson} onBack={jest.fn()} />;
}

const lessonButton = (key: 'lessonDone' | 'lessonOpen' | 'lessonLocked', t: string, next = false) =>
  screen.getByRole('button', {
    name: next
      ? `${i18n.t(`people.${key}`, { title: t })}. ${i18n.t('people.upNext')}`
      : i18n.t(`people.${key}`, { title: t }),
  });

describe('People of the Bible screens (D98)', () => {
  beforeEach(() => {
    setClockForTests({
      now: () => new Date('2027-01-11T15:00:00Z'),
      timeZone: () => 'Asia/Yerevan',
    });
    setChannel('development');
    useAccount.setState({ ...SIGNED_OUT });
    useProgress.setState({ results: [] });
    useServer.setState({ snapshot: null });
    usePacks.setState({ known: [] });
    useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true, activeCourses: [] });
    jest.mocked(WebBrowser.openBrowserAsync).mockClear();
  });
  afterEach(() => {
    setUiLanguage('en');
    jest.restoreAllMocks();
  });

  it('D98: the course is not in the course list, only behind its folder', () => {
    expect((getCourses().ok ? getCourses() : null)?.ok).toBe(true);
    const listed = getCourses();
    expect(listed.ok && listed.value.map((c) => c.id)).not.toContain('bible-people');
    expect(getCourse('bible-people')?.code).toBe('pp');
  });

  it.each(['en', 'hy', 'ru'] as const)(
    'D98, D99: the Courses tab shows the folder, not a course card (%s)',
    async (l) => {
      await i18n.changeLanguage(l);
      const onOpenPeople = jest.fn();
      await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={onOpenPeople} />);
      expect(screen.getByRole('header', { name: i18n.t('people.title') })).toBeOnTheScreen();
      expect(screen.getByText(i18n.t('people.count', { count: 2 }))).toBeOnTheScreen();
      expect(
        screen.queryByRole('button', {
          name: i18n.t('courses.addLabel', { course: i18n.t('people.title') }),
        }),
      ).toBeNull();
      fireEvent.press(screen.getByRole('button', { name: i18n.t('people.openLabel') }));
      expect(onOpenPeople).toHaveBeenCalled();
    },
  );

  it.each([
    ['en', 'Bible Heroes', '2 heroes', 'Open Bible Heroes'],
    ['hy', 'Աստվածաշնչի հերոսներ', '2 հերոս', 'Բացել Աստվածաշնչի հերոսների ցանկը'],
    ['ru', 'Герои Библии', '2 героя', 'Открыть «Герои Библии»'],
  ] as const)(
    "D98, D99: the folder is called Bible Heroes from the app's strings, not course.json (%s)",
    async (l, title, count, open) => {
      await i18n.changeLanguage(l);
      expect(getCourse('bible-people')?.title[l]).not.toBe(title);
      await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={jest.fn()} />);
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
      expect(screen.getByText(count)).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: open })).toBeOnTheScreen();
      await render(<PeoplePage />);
      expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
    },
  );

  it('D98, D99: hero count plurals work in hy, en and ru', () => {
    expect(i18n.t('people.count', { count: 1, lng: 'en' })).toBe('1 hero');
    expect(i18n.t('people.count', { count: 36, lng: 'en' })).toBe('36 heroes');
    expect(i18n.t('people.count', { count: 36, lng: 'hy' })).toBe('36 հերոս');
    expect(i18n.t('people.count', { count: 1, lng: 'ru' })).toBe('1 герой');
    expect(i18n.t('people.count', { count: 2, lng: 'ru' })).toBe('2 героя');
    expect(i18n.t('people.count', { count: 36, lng: 'ru' })).toBe('36 героев');
  });

  it('D98: the folder sits between "My courses" and "Add a course"', async () => {
    useSettings.getState().addCourse('simple-bible', '2027-01-10T08:00:00Z');
    await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={jest.fn()} />);
    const headers = screen
      .getAllByRole('header')
      .map((h) => (h.props.accessibilityLabel ?? h.props.children) as unknown);
    const at = (text: string) => headers.indexOf(text);
    expect(at(i18n.t('me.myCourses'))).toBeGreaterThanOrEqual(0);
    expect(at(i18n.t('people.title'))).toBeGreaterThan(at(i18n.t('me.myCourses')));
    expect(at(i18n.t('courses.addSection'))).toBeGreaterThan(at(i18n.t('people.title')));
  });

  it('D98: a tap anywhere on the folder opens it, and screen readers hear one button', async () => {
    const onOpenPeople = jest.fn();
    await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={onOpenPeople} />);
    fireEvent.press(screen.getByTestId('people-folder-card'));
    expect(onOpenPeople).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('button', { name: i18n.t('people.openLabel') })).toHaveLength(1);
  });

  it('D98: the folder tile shows people with lessons, a missing favourite replaced by the next', async () => {
    // The sample people on the phone are Adam and Eve and Noah (no David, Moses or Mary).
    await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={jest.fn()} />);
    const hidden = { includeHiddenElements: true };
    expect(screen.getByTestId('person-icon-ark', hidden)).toBeTruthy();
    expect(screen.getByTestId('person-icon-leaf', hidden)).toBeTruthy();
    expect(screen.queryByTestId('person-icon-tablets', hidden)).toBeNull();
  });

  it('R23, D98: production shows approved lessons only; with none, the folder is hidden', async () => {
    setChannel('production');
    await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={jest.fn()} />);
    expect(screen.queryByText(i18n.t('people.title'))).toBeNull();
    expect((await renderHook(() => usePeople())).result.current).toEqual([]);
  });

  it.each(['en', 'hy', 'ru'] as const)(
    'D98, D99: the list shows each person with logo, name and progress (%s)',
    async (l) => {
      await i18n.changeLanguage(l);
      done('pp-1-01');
      const onOpenPerson = jest.fn();
      await render(<PeoplePage onOpenPerson={onOpenPerson} />);
      const name = l === 'hy' ? 'Ադամ և Եվա' : l === 'ru' ? 'Адам и Ева' : 'Adam and Eve';
      expect(screen.getByText(name)).toBeOnTheScreen();
      expect(screen.getByText(i18n.t('people.progress', { count: 1, total: 2 }))).toBeOnTheScreen();
      expect(screen.getByTestId('person-icon-leaf', { includeHiddenElements: true })).toBeTruthy();
      fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name}\\.`) }));
      expect(onOpenPerson).toHaveBeenCalledWith('adam-and-eve');
    },
  );

  it("D98: a person's first lesson is open and up next, the next one locked; no course labels", async () => {
    const onOpenLesson = jest.fn();
    await render(<PersonPage id="adam-and-eve" onOpenLesson={onOpenLesson} />);
    const second = lessonButton('lessonLocked', title(1, 2));
    expect(second).toBeDisabled();
    expect(screen.getByText(i18n.t('people.lockedHint'))).toBeOnTheScreen();
    fireEvent.press(lessonButton('lessonOpen', title(1, 1), true));
    expect(onOpenLesson).toHaveBeenCalledWith('pp-1-01');
    expect(screen.queryByText('Simple Bible')).toBeNull();
    expect(screen.queryByText('Deeper Bible')).toBeNull();
    // R5, R7: the course is never added to "My courses".
    expect(useSettings.getState().activeCourses).toEqual([]);
  });

  it('D108: paid lessons show their title with a lock and open the plans; with access they wait for their pack', async () => {
    const intro = getLesson('pp-2-01', 'en', 'development');
    if (!intro.ok) throw new Error('pp-2-01');
    const { passageLabel, passageRef } = intro.value.lesson;
    mockOutline.mockReturnValue([
      { id: 'pp-2-09', lang: 'en', level: 2, position: 9, title: 'A paid story', passageLabel, passageRef },
    ]);
    try {
      const onOpenLesson = jest.fn();
      await render(<PersonPage id="noah" onOpenLesson={onOpenLesson} />);
      const paid = screen.getByRole('button', { name: i18n.t('people.lessonPaid', { title: 'A paid story' }) });
      expect(paid).toBeEnabled();
      expect(screen.getByText(i18n.t('people.paidHint'))).toBeOnTheScreen();
      await fireEvent.press(paid);
      expect(onOpenLesson).toHaveBeenCalledWith('pp-2-09');
      // Story order is kept: the paid row comes after the lessons before it.
      const rows = screen.getByTestId('person-lessons-list').props.data as { lessonId: string }[];
      expect(rows.at(-1)?.lessonId).toBe('pp-2-09');

      useHeroes.setState({
        owner: null,
        access: {
          status: 'active', plan: 'monthly', nextPlan: null, store: 'google', isTest: true, simulated: true,
          renews: true, paidUntil: '2027-02-11T15:00:00.000Z', graceUntil: null,
          accessUntil: '2027-02-11T15:00:00.000Z', offlineUntil: '2027-01-18T15:00:00.000Z',
          verifiedAt: '2027-01-11T14:00:00.000Z', mine: false,
        },
      });
      await render(<PersonPage id="noah" onOpenLesson={onOpenLesson} />);
      expect(
        screen.getByRole('button', { name: i18n.t('people.lessonDownloading', { title: 'A paid story' }) }),
      ).toBeDisabled();
    } finally {
      mockOutline.mockReturnValue([]);
      useHeroes.setState({ access: null, owner: null });
    }
  });

  it("D98: people don't lock each other, and the lesson screen follows the same rule", async () => {
    await render(<PersonPage id="noah" />);
    expect(lessonButton('lessonOpen', title(2, 1), true)).toBeEnabled();
    const open = (await renderHook(() => useLessonEntry('pp-2-01'))).result.current;
    expect(open.ok && open.value.testMode).toBe(false);
    const locked = (await renderHook(() => useLessonEntry('pp-2-02'))).result.current;
    expect(locked).toEqual({ ok: false, error: { kind: 'locked-lesson', lessonId: 'pp-2-02' } });
  });

  it('D98: a finished person shows "Finished" with a full bar, and every lesson can be repeated', async () => {
    done('pp-1-01', 'pp-1-02');
    const onOpenLesson = jest.fn();
    await render(<PersonPage id="adam-and-eve" onOpenLesson={onOpenLesson} />);
    expect(screen.getByText(i18n.t('people.finished'))).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        `${i18n.t('people.finished')}. ${i18n.t('people.progressLabel', { count: 2, total: 2 })}`,
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(i18n.t('people.upNext'))).toBeNull();
    fireEvent.press(lessonButton('lessonDone', title(1, 1)));
    expect(onOpenLesson).toHaveBeenCalledWith('pp-1-01');
  });

  it('D98: a lesson added later is next and takes the "Finished" mark away', async () => {
    // Noah has two lessons; only the first is done, as if the second had been added later.
    done('pp-2-01');
    await render(<PersonPage id="noah" />);
    expect(screen.queryByText(i18n.t('people.finished'))).toBeNull();
    expect(lessonButton('lessonOpen', title(2, 2), true)).toBeEnabled();
  });

  it.each(['en', 'hy', 'ru'] as const)(
    'R14, D25, D99: "Read in the Bible" names the passage in words and opens the reader (%s)',
    async (l) => {
      await i18n.changeLanguage(l);
      await render(<PersonPage id="adam-and-eve" />);
      const r = getLesson('pp-1-01', l, 'development');
      if (!r.ok) throw new Error('pp-1-01');
      const { passageLabel, passageRef } = r.value.lesson;
      expect(screen.getAllByText(passageLabel).length).toBeGreaterThan(0);
      fireEvent.press(
        screen.getAllByRole('link', {
          name: i18n.t('people.readLabel', { passage: passageLabel }),
        })[0]!,
      );
      expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
        readerUrl(passageRef, r.value.lesson.lang),
      );
      for (const { shown } of texts()) {
        expect(shown).not.toMatch(/\d+\s*[:.,]\s*\d+/);
        expect(shown).not.toContain(`${passageRef.chapter} `);
      }
    },
  );

  it("R22, D98: a person whose pack isn't downloaded yet is listed and says so", async () => {
    usePacks.setState({ known: [abrahamPack] });
    await render(<PeoplePage />);
    expect(screen.getByText('Abraham and Sarah')).toBeOnTheScreen();
    expect(screen.getByText(i18n.t('people.notDownloaded'))).toBeOnTheScreen();
  });

  it('D98: related people are links; one this build does not show has none', async () => {
    const onOpenPerson = jest.fn();
    await render(<PersonPage id="noah" onOpenPerson={onOpenPerson} />);
    expect(
      screen.queryByRole('link', {
        name: i18n.t('people.relatedLabel', { name: 'Abraham and Sarah' }),
      }),
    ).toBeNull();
    fireEvent.press(
      screen.getByRole('link', { name: i18n.t('people.relatedLabel', { name: 'Adam and Eve' }) }),
    );
    expect(onOpenPerson).toHaveBeenCalledWith('adam-and-eve');
  });

  it('D98: a person with no lessons yet is hidden from the list, related links and the folder count', async () => {
    usePacks.setState({ known: [{ ...abrahamPack, level: 4, path: 'packs/bible-people-4.json' }] });
    await render(<PeoplePage />);
    expect(screen.queryByText('Moses')).toBeNull();
    await render(<PersonPage id="adam-and-eve" />);
    expect(screen.queryByText('Moses')).toBeNull();
    expect(
      screen.getByRole('link', { name: i18n.t('people.relatedLabel', { name: 'Noah' }) }),
    ).toBeOnTheScreen();
    await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={jest.fn()} />);
    expect(screen.getByText(i18n.t('people.count', { count: 2 }))).toBeOnTheScreen();
  });

  it('D98: a person this build does not show has a clear message', async () => {
    await render(<PersonPage id="abraham" />);
    expect(screen.getByText(i18n.t('people.notFound'))).toBeOnTheScreen();
  });

  it('D98: finishing the last lesson of a person finishes their story, not a level', () => {
    done('pp-1-01');
    expect(completionFor({ id: 'pp-1-02', course: 'bible-people', lang: 'en' })).toEqual({
      kind: 'person',
      level: 1,
    });
    expect(completionFor({ id: 'pp-2-01', course: 'bible-people', lang: 'en' })).toBeNull();
  });

  it.each(['en', 'hy', 'ru'] as const)(
    'D98, D99: the finished screen shows the name, "You finished this story.", the logo, the lessons and people to read next (%s)',
    async (l) => {
      await i18n.changeLanguage(l);
      done('pp-1-01', 'pp-1-02');
      const onOpenPerson = jest.fn();
      await render(
        <PersonComplete
          level={1}
          lang={l}
          moment={{ mood: 'cheer', line: null, confetti: false }}
          onOpenPerson={onOpenPerson}
          onContinue={jest.fn()}
        />,
      );
      const name = l === 'hy' ? 'Ադամ և Եվա' : l === 'ru' ? 'Адам и Ева' : 'Adam and Eve';
      expect(screen.getByRole('header', { name })).toBeOnTheScreen();
      expect(screen.getByText(i18n.t('people.completeStory'))).toBeOnTheScreen();
      expect(i18n.t('people.completeStory')).toBe(
        l === 'hy'
          ? 'Դուք ավարտեցիք այս պատմությունը։'
          : l === 'ru'
            ? 'Вы прошли эту историю.'
            : 'You finished this story.',
      );
      expect(screen.getByText(i18n.t('people.completeCount', { count: 2 }))).toBeOnTheScreen();
      expect(screen.queryByText(i18n.t('milestone.levelTitle', { number: 1 }))).toBeNull();
      const noah = l === 'hy' ? 'Նոյ' : l === 'ru' ? 'Ной' : 'Noah';
      // Moses is related too, but has no lessons yet: never suggested.
      expect(screen.getAllByRole('button', { name: /^(Open|Բացել|Открыть)/ })).toHaveLength(1);
      fireEvent.press(
        screen.getByRole('button', { name: i18n.t('people.completeNextLabel', { name: noah }) }),
      );
      expect(onOpenPerson).toHaveBeenCalledWith('noah');
    },
  );

  it('D98: with every related person finished, the next unfinished person is suggested', async () => {
    usePacks.setState({ known: [abrahamPack] });
    done('pp-1-01', 'pp-1-02', 'pp-2-01', 'pp-2-02');
    await render(
      <PersonComplete
        level={1}
        lang="en"
        moment={{ mood: 'cheer', line: null, confetti: false }}
        onOpenPerson={jest.fn()}
        onContinue={jest.fn()}
      />,
    );
    expect(
      screen.queryByRole('button', { name: i18n.t('people.completeNextLabel', { name: 'Noah' }) }),
    ).toBeNull();
    expect(
      screen.getByRole('button', {
        name: i18n.t('people.completeNextLabel', { name: 'Abraham and Sarah' }),
      }),
    ).toBeOnTheScreen();
  });

  it("R19, D98: Practice has a person's mistakes though the course is never in My courses", async () => {
    useProgress.setState({
      results: [
        fakeResult({
          lessonId: 'pp-1-01',
          courseId: 'bible-people',
          localDate: localDate('2027-01-10'),
          finishedAt: '2027-01-10T08:04:00.000Z',
          wrongExerciseIds: ['pp-1-01-e1'],
        }),
      ],
    });
    const due = (await renderHook(() => useDueItems())).result.current;
    expect(due.map((i) => [i.courseId, i.exerciseId])).toEqual([['bible-people', 'pp-1-01-e1']]);
    expect(useSettings.getState().activeCourses).toEqual([]);
  });

  it.each(['en', 'hy', 'ru'] as const)(
    'Accessibility: on a small phone at 200% text nothing is cut off (%s)',
    async (l) => {
      jest
        .spyOn(RN, 'useWindowDimensions')
        .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 2 });
      await i18n.changeLanguage(l);
      await render(<PersonPage id="adam-and-eve" />);
      expect(screen.getByText(title(1, 1))).toBeOnTheScreen();
      expect(screen.getAllByText(i18n.t('people.read'))).toHaveLength(2);
      for (const { numberOfLines } of texts()) expect(numberOfLines).toBeUndefined();
    },
  );

  it.each(['light', 'dark'] as const)(
    'D98, D107: Bible Heroes card uses day and night theme colours and renders 4 mini logos (%s)',
    async (scheme) => {
      jest.spyOn(RN, 'useColorScheme').mockReturnValue(scheme);
      const onOpen = jest.fn();
      await render(
        <PeopleFolderCard count={36} icons={['crown', 'ark', 'tablets', 'lily']} onOpen={onOpen} />,
      );
      expect(screen.getByRole('header', { name: 'Bible Heroes' })).toBeOnTheScreen();
      expect(screen.getByText('36 heroes')).toBeOnTheScreen();
      const hidden = { includeHiddenElements: true };
      for (const icon of ['crown', 'ark', 'tablets', 'lily']) {
        expect(screen.getByTestId(`person-icon-${icon}`, hidden)).toBeTruthy();
      }
      expect(personIconColors[scheme].accent).toBeTruthy();
      fireEvent.press(screen.getByTestId('people-folder-card'));
      expect(onOpen).toHaveBeenCalledTimes(1);
    },
  );

  it('D98: a person with 75 lessons uses a virtualized FlatList and keeps header and related links', async () => {
    const sample = getLesson('pp-1-01', 'en', 'development');
    if (!sample.ok) throw new Error('pp-1-01');
    const manyLessons = Array.from({ length: 75 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      const lessonId = `pp-15-${n}`;
      return {
        lessonId,
        state: i === 0 ? ('open' as const) : ('locked' as const),
        title: `Lesson item ${i + 1}`,
        passageLabel: sample.value.lesson.passageLabel,
        passageRef: sample.value.lesson.passageRef,
        lang: sample.value.lesson.lang,
        entry: {
          ...sample.value,
          lesson: {
            ...sample.value.lesson,
            id: lessonId,
            level: 15,
            position: i + 1,
            title: `Lesson item ${i + 1}`,
          },
        },
      };
    });
    const davidView = {
      person: {
        id: 'david',
        order: 15,
        name: { en: 'David', hy: 'Դավիթ', ru: 'Давид' },
        subtitle: { en: 'Shepherd and king', hy: 'Հովիվ և թագավոր', ru: 'Пастух и царь' },
        icon: 'crown',
        lessons: manyLessons.map((l) => l.lessonId),
        related: ['adam-and-eve'],
      },
      lessons: manyLessons,
      done: 0,
      finished: false,
      onPhone: true,
    };
    const onOpenLesson = jest.fn();
    const relatedView = {
      person: {
        id: 'adam-and-eve',
        order: 1,
        name: { en: 'Adam and Eve', hy: 'Ադամ և Եվա', ru: 'Адам и Ева' },
        subtitle: { en: 'The first people', hy: 'Առաջին մարդիկ', ru: 'Первые люди' },
        icon: 'leaf',
        lessons: ['pp-1-01'],
        related: [],
      },
      lessons: [],
      done: 0,
      finished: false,
      onPhone: true,
    };
    await render(
      <PersonScreen
        view={davidView}
        people={[davidView, relatedView]}
        onOpenLesson={onOpenLesson}
        onOpenPerson={jest.fn()}
        onBack={jest.fn()}
      />,
    );
    const list = screen.getByTestId('person-lessons-list');
    expect(list.props.data).toHaveLength(75);
    expect(screen.getByText('0 of 75')).toBeOnTheScreen();
    fireEvent.press(lessonButton('lessonOpen', 'Lesson item 1', true));
    expect(onOpenLesson).toHaveBeenCalledWith('pp-15-01');
    expect(screen.getByRole('link', { name: 'Open Adam and Eve' })).toBeOnTheScreen();
  });
});
