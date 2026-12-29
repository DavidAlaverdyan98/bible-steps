import { fireEvent, render, screen } from '@testing-library/react-native';

import { fakeLesson } from '@/content/fixtures';
import type { ManifestEntry } from '@/content/packFormat';
import { LessonSchema } from '@/content/schema';
import type { LocalDate } from '@/domain/time.ts';
import { i18n } from '@/i18n';
import { setClockForTests } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { usePacks } from '@/state/packs';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult, fakeServerState } from '@/state/testing';
import { courseColors } from '@/ui/tokens';

import { LessonPlayer } from '../lesson/LessonPlayer';
import { fakeExercises, quietMoments } from '../lesson/testing';
import { CourseComplete } from './CourseComplete';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));
// The bundled lessons are drafts, shown in development builds (D27).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));
const mockShare = jest.fn<Promise<{ ok: true; value: null }>, [unknown, string]>();
jest.mock('@/lib/shareImage', () => ({
  shareViewAsImage: (view: unknown, title: string) => mockShare(view, title),
}));
jest.mock('../account/appAccount', () => ({ accountDeps: () => null }));

/**
 * The test course's last level-1 lesson, played with the fake exercises (no Bible text, AGENTS #1).
 * The test course (development channel only, D69) has a single level in course.json; the real
 * courses have more. If it gains a second one, use a course that has one.
 */
const last = () => ({
  lesson: LessonSchema.parse(
    fakeLesson({
      id: 'tst-1-02',
      course: 'test-course',
      position: 2,
      exercises: fakeExercises('tst-1-02'),
    }),
  ),
  isDraft: true,
  isFallbackLanguage: false,
});
const doneBefore = ['tst-1-01'].map((lessonId, i) =>
  fakeResult({
    clientResultId: `00000000-0000-4000-8000-00000000000${i}`,
    courseId: 'test-course',
    lessonId,
  }),
);
const level2: ManifestEntry = {
  course: 'test-course',
  lang: 'en',
  level: 2,
  version: 1,
  sha256: 'a'.repeat(64),
  path: 'packs/test-course/en/level-2-aaaaaaaaaaaaaaaa.json',
  lessons: 1,
  bytes: 100,
  title: { hy: 'Երկրորդ մակարդակ', en: 'A made-up second level', ru: 'Придуманный второй уровень' },
  about: {
    hy: 'Մի կեղծ նախադասություն։',
    en: 'A made-up sentence about level two.',
    ru: 'Придуманное предложение о втором уровне.',
  },
};

async function finishLast(onExit = jest.fn()) {
  await render(
    <LessonPlayer entry={last()} onExit={onExit} random={() => 0} moments={quietMoments} />,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
  for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) {
    await fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${text},`) }));
    await fireEvent.press(screen.getByRole('button', { name: 'Check' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' })); // the Complete screen
  return onExit;
}

describe('S16 level and course complete (D67)', () => {
  beforeEach(async () => {
    setClockForTests({
      now: () => new Date('2027-01-11T10:00:00Z'),
      timeZone: () => 'Asia/Yerevan',
    });
    mockShare.mockReset().mockResolvedValue({ ok: true, value: null });
    useAccount.setState({ ...SIGNED_OUT });
    useServer.setState({ snapshot: null });
    useProgress.setState({ results: doneBefore });
    useSettings.setState({
      ...DEFAULT_SETTINGS,
      activeCourses: [
        { courseId: 'test-course', addedAt: '2027-01-01T08:00:00.000Z', active: true },
      ],
    });
    usePacks.getState().apply([], []);
    await i18n.changeLanguage('en');
  });
  afterEach(() => {
    usePacks.getState().apply([], []);
    setClockForTests(null);
  });

  it('S16: the last lesson of the only level: Course complete, the date and a certificate to share', async () => {
    const onExit = await finishLast();
    expect(screen.getByRole('header', { name: 'Course complete' })).toBeOnTheScreen();
    expect(screen.getByText('You finished the whole course. Well done!')).toBeOnTheScreen();
    expect(
      screen.getByLabelText('Certificate: TEST – do not ship, course complete, January 11, 2027'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Share the certificate' }));
    expect(mockShare).toHaveBeenCalledWith(expect.anything(), 'Share your certificate');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('S16, R22: with a level 2 still to download: Level 1 complete, what level 2 is about', async () => {
    usePacks.getState().apply([], [level2]);
    await finishLast();
    expect(
      screen.getByTestId('milestone-stone-lit', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(screen.getByText('Level 1 complete')).toBeOnTheScreen();
    expect(screen.getByText('TEST – do not ship · Test level')).toBeOnTheScreen();
    expect(
      screen.getByRole('header', { name: 'Next: Level 2 · A made-up second level' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('A made-up sentence about level two.')).toBeOnTheScreen();
    expect(screen.getByText("This level downloads when you're online.")).toBeOnTheScreen();
    expect(screen.queryByText('Course complete')).toBeNull();
  });

  it('S16, D67: shown once: finishing the last lesson again goes straight back', async () => {
    useProgress.setState({ results: [...doneBefore, fakeResult({ courseId: 'test-course', lessonId: 'tst-1-02' })] });
    const onExit = await finishLast();
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Course complete')).toBeNull();
  });

  it('S16, D67: done on another phone (in the server snapshot) also counts as already done', async () => {
    useProgress.setState({ results: [] });
    useServer.setState({
      snapshot: fakeServerState({
        courses: [
          {
            courseId: 'test-course',
            active: true,
            currentLessonId: 'tst-1-02',
            completedLessonIds: ['tst-1-01', 'tst-1-02'],
          },
        ],
      }),
    });
    const onExit = await finishLast();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('S16: a level that leaves more lessons open shows nothing extra', async () => {
    useProgress.setState({ results: [] });
    const onExit = await finishLast();
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('S16: in Armenian, with the date written out for hy-AM', async () => {
    await i18n.changeLanguage('hy');
    const hy = last();
    hy.lesson = LessonSchema.parse({ ...hy.lesson, lang: 'hy' });
    await render(
      <LessonPlayer entry={hy} onExit={jest.fn()} random={() => 0} moments={quietMoments} />,
    );
    // Answer in Armenian UI: the fake exercises' texts stay as written.
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('lesson.start') }));
    for (const text of ['Beta', 'True', 'Red', 'False', 'Three']) {
      const name =
        text === 'True' || text === 'False'
          ? i18n.t(text === 'True' ? 'lesson.true' : 'lesson.false')
          : text;
      await fireEvent.press(screen.getByRole('radio', { name: new RegExp(`^${name},`) }));
      await fireEvent.press(screen.getByRole('button', { name: i18n.t('common.check') }));
      await fireEvent.press(screen.getByRole('button', { name: i18n.t('common.continue') }));
    }
    await fireEvent.press(screen.getByRole('button', { name: i18n.t('common.continue') }));
    expect(screen.getByRole('header', { name: 'Դասընթացն ավարտված է' })).toBeOnTheScreen();
    expect(
      screen.getByLabelText(/^Վկայական՝ TEST – do not ship, դասընթացն ավարտված է, /),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Կիսվել վկայականով' })).toBeOnTheScreen();
    await i18n.changeLanguage('en');
  });

  it('S16: no name and no verse numbers on the certificate', async () => {
    await finishLast();
    const label = screen.getByLabelText(/^Certificate:/).props.accessibilityLabel as string;
    expect(label).not.toMatch(/\d+\s*[:։.]\s*\d+/);
  });

  it('S16: CourseComplete confetti uses the completed course colour', async () => {
    const view = await render(
      <CourseComplete
        courseId="deeper-bible"
        courseTitle="Deeper Bible"
        date={'2027-01-11' as LocalDate}
        lang="en"
        moment={{ mood: 'cheer', confetti: true, line: null }}
        onContinue={jest.fn()}
      />,
    );
    expect(JSON.stringify(view.toJSON())).toContain(courseColors.light['deeper-bible'].fill);
  });
});
