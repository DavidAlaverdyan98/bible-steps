import { fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import * as RN from 'react-native';

import { env } from '@/config/env';
import { readerUrl } from '@/config/reader';
import { getLesson } from '@/content/loader';
import type { ManifestEntry } from '@/content/packFormat';
import { i18n, setUiLanguage } from '@/i18n';
import { setClockForTests } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { usePacks } from '@/state/packs';
import { usePeople } from '@/state/people';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import { CoursesScreen } from '../courses/CoursesScreen';
import { useLessonEntry } from '../lesson/useLessonEntry';
import { PeopleScreen } from './PeopleScreen';
import { PersonScreen } from './PersonScreen';

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));
/** The channel this build shows lessons for (R23); the people hooks read it at each render. */
const setChannel = (contentChannel: 'development' | 'production') =>
  Object.assign(env, { contentChannel });
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));

/* In tests only level 1 is on the phone, so Adam and Eve (sb-1-02, sb-1-03 first) is the one
   person shown until a pack is listed in the manifest. */

function pack(course: string, level: number): ManifestEntry {
  return {
    course,
    lang: 'en',
    level,
    version: 1,
    sha256: 'a'.repeat(64),
    path: `packs/${course}-${level}.json`,
    lessons: 5,
    bytes: 1000,
    title: { en: 'Level', hy: 'Մակարդակ' },
  };
}

const done = (...lessonIds: string[]) =>
  useProgress.setState({
    results: lessonIds.map((lessonId, i) =>
      fakeResult({ lessonId, clientResultId: `3b2c7a8e-0000-4000-8000-00000000000${i}` }),
    ),
  });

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

function PeoplePage({ onOpenPerson }: { onOpenPerson: (id: string) => void }) {
  return <PeopleScreen people={usePeople()} onOpenPerson={onOpenPerson} onBack={jest.fn()} />;
}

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

const title = (id: string) => {
  const r = getLesson(id, i18n.language === 'hy' ? 'hy' : 'en', 'development');
  if (!r.ok) throw new Error(id);
  return r.value.lesson.title;
};

describe('People of the Bible screens (D96)', () => {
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

  it.each(['en', 'hy'] as const)(
    'D96: the Courses tab has a People of the Bible folder (%s)',
    async (lang) => {
      await i18n.changeLanguage(lang);
      const onOpenPeople = jest.fn();
      await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={onOpenPeople} />);
      expect(screen.getByRole('header', { name: i18n.t('people.title') })).toBeOnTheScreen();
      expect(screen.getByText(i18n.t('people.count', { count: 1 }))).toBeOnTheScreen();
      fireEvent.press(screen.getByRole('button', { name: i18n.t('people.openLabel') }));
      expect(onOpenPeople).toHaveBeenCalled();
    },
  );

  it('R23, D96: production shows approved lessons only, so with none approved the folder is hidden', async () => {
    setChannel('production');
    await render(<CoursesScreen onOpenCourse={jest.fn()} onOpenPeople={jest.fn()} />);
    expect(screen.queryByText(i18n.t('people.title'))).toBeNull();
    expect((await renderHook(() => usePeople())).result.current).toEqual([]);
  });

  it.each(['en', 'hy'] as const)(
    'D96: the list shows each person with logo, name and progress (%s)',
    async (lang) => {
      await i18n.changeLanguage(lang);
      done('sb-1-02');
      const onOpenPerson = jest.fn();
      await render(<PeoplePage onOpenPerson={onOpenPerson} />);
      const name = lang === 'hy' ? 'Ադամ և Եվա' : 'Adam and Eve';
      expect(screen.getByText(name)).toBeOnTheScreen();
      expect(screen.getByText(i18n.t('people.progress', { count: 1, total: 2 }))).toBeOnTheScreen();
      expect(screen.getByTestId('person-icon-leaf', { includeHiddenElements: true })).toBeTruthy();
      fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name}\\.`) }));
      expect(onOpenPerson).toHaveBeenCalledWith('adam-and-eve');
    },
  );

  it("D96: a person's first lesson is open and up next; the next one is locked", async () => {
    const onOpenLesson = jest.fn();
    await render(<PersonPage id="adam-and-eve" onOpenLesson={onOpenLesson} />);
    const course = 'Simple Bible';
    const first = screen.getByRole('button', {
      name: `${i18n.t('people.lessonOpen', { title: title('sb-1-02'), course })}. ${i18n.t('people.upNext')}`,
    });
    const second = screen.getByRole('button', {
      name: i18n.t('people.lessonLocked', { title: title('sb-1-03'), course }),
    });
    expect(second).toBeDisabled();
    expect(screen.getByText(i18n.t('people.lockedHint'))).toBeOnTheScreen();
    fireEvent.press(second);
    expect(onOpenLesson).not.toHaveBeenCalled();
    fireEvent.press(first);
    expect(onOpenLesson).toHaveBeenCalledWith('sb-1-02');
    // R5, R7: opening a lesson from a person's page never adds its course.
    expect(useSettings.getState().activeCourses).toEqual([]);
  });

  it('D96: a lesson done anywhere shows done, and the next lesson of the person opens', async () => {
    done('sb-1-02');
    await render(<PersonPage id="adam-and-eve" />);
    const course = 'Simple Bible';
    expect(
      screen.getByRole('button', {
        name: i18n.t('people.lessonDone', { title: title('sb-1-02'), course }),
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole('button', {
        name: `${i18n.t('people.lessonOpen', { title: title('sb-1-03'), course })}. ${i18n.t('people.upNext')}`,
      }),
    ).toBeEnabled();
    expect(
      screen.getByLabelText(i18n.t('people.progressLabel', { count: 1, total: 2 })),
    ).toBeOnTheScreen();
  });

  it('D96: the lesson screen plays a lesson a person opens, though its course road has not reached it', async () => {
    // Nothing done: the road opens sb-1-01 only; Adam and Eve open sb-1-02.
    const open = (await renderHook(() => useLessonEntry('sb-1-02'))).result.current;
    expect(open.ok && open.value.testMode).toBe(false);
    const locked = (await renderHook(() => useLessonEntry('sb-1-03'))).result.current;
    expect(locked).toEqual({ ok: false, error: { kind: 'locked-lesson', lessonId: 'sb-1-03' } });
  });

  it.each(['en', 'hy'] as const)(
    'R14, D25: "Read in the Bible" names the passage in words and opens the reader (%s)',
    async (lang) => {
      await i18n.changeLanguage(lang);
      await render(<PersonPage id="adam-and-eve" />);
      const r = getLesson('sb-1-02', lang, 'development');
      if (!r.ok) throw new Error('sb-1-02');
      const { passageLabel, passageRef } = r.value.lesson;
      expect(screen.getByText(passageLabel)).toBeOnTheScreen();
      fireEvent.press(
        screen.getByRole('link', { name: i18n.t('people.readLabel', { passage: passageLabel }) }),
      );
      expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
        readerUrl(passageRef, r.value.lesson.lang),
      );
      // No chapter or verse numbers anywhere on the page.
      for (const { shown } of texts()) {
        expect(shown).not.toMatch(/\d+\s*[:.,]\s*\d+/);
        expect(shown).not.toContain(String(passageRef.chapter) + ' ');
      }
    },
  );

  it("R22, D96: a lesson in a level not downloaded yet says so, and the person's chain waits for it", async () => {
    usePacks.setState({ known: [pack('simple-bible', 2)] });
    done('sb-1-02', 'sb-1-03');
    await render(<PersonPage id="adam-and-eve" />);
    // sb-2-01, sb-2-02 and sb-2-03 come in the level 2 pack; Deeper Bible's levels aren't listed.
    expect(screen.getAllByText(i18n.t('people.notDownloaded'))).toHaveLength(3);
    expect(
      screen.getAllByLabelText(
        `${i18n.t('people.lessonComing', { course: 'Simple Bible' })}. ${i18n.t('people.notDownloaded')}`,
      ),
    ).toHaveLength(3);
    expect(screen.queryByText(i18n.t('people.upNext'))).toBeNull();
  });

  it('D96: a related person this build does not show yet has no link', async () => {
    await render(<PersonPage id="adam-and-eve" />);
    expect(screen.queryByText(i18n.t('people.related'))).toBeNull(); // Noah has no lesson here yet
  });

  it('D96: related people are links to their pages', async () => {
    const onOpenPerson = jest.fn();
    usePacks.setState({ known: [pack('simple-bible', 3)] });
    await render(<PersonPage id="adam-and-eve" onOpenPerson={onOpenPerson} />);
    expect(screen.getByRole('header', { name: i18n.t('people.related') })).toBeOnTheScreen();
    fireEvent.press(
      screen.getByRole('link', { name: i18n.t('people.relatedLabel', { name: 'Noah' }) }),
    );
    expect(onOpenPerson).toHaveBeenCalledWith('noah');
  });

  it('D96: a person this build does not show has a clear message', async () => {
    await render(<PersonPage id="noah" />);
    expect(screen.getByText(i18n.t('people.notFound'))).toBeOnTheScreen();
  });

  it.each(['en', 'hy'] as const)(
    'Accessibility: on a small phone at 200% text nothing is cut off (%s)',
    async (lang) => {
      jest
        .spyOn(RN, 'useWindowDimensions')
        .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 2 });
      await i18n.changeLanguage(lang);
      await render(<PersonPage id="adam-and-eve" />);
      expect(screen.getByText(title('sb-1-02'))).toBeOnTheScreen();
      expect(screen.getAllByText(i18n.t('people.read'))).toHaveLength(2);
      for (const { numberOfLines } of texts()) expect(numberOfLines).toBeUndefined();
    },
  );
});
