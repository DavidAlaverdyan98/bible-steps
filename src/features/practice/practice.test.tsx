import { fireEvent, render, screen } from '@testing-library/react-native';

import { getLessons } from '@/content/loader';
import { localDate } from '@/domain/time.ts';
import type { Exercise } from '@/domain/types.ts';
import { i18n, setUiLanguage } from '@/i18n';
import { setClockForTests } from '@/lib/clock';
import { SIGNED_OUT, useAccount } from '@/state/account';
import { useProgress } from '@/state/progress';
import { useServer } from '@/state/server';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import { SheetHost } from '@/ui/SheetHost';

import { HomeScreen } from '../home/HomeScreen';
import { quietMoments } from '../lesson/testing';
import { PracticeScreen } from './PracticeScreen';

// The bundled lessons are drafts, shown in development builds (D27).
jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));

const lesson = (() => {
  const r = getLessons('simple-bible', 'en', 'development');
  const first = r.ok ? r.value[0]?.lesson : undefined;
  if (!first) throw new Error('bundle');
  return first;
})();
/** A pick-one exercise of the first lesson, so the test can answer it by its option. */
const exercise = (() => {
  const e = lesson.exercises.find(
    (x) => x.type === 'multiple_choice' || x.type === 'true_false' || x.type === 'fill_gap',
  );
  if (!e) throw new Error('no pick-one exercise in the first lesson');
  return e;
})();

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tap = (name: string | RegExp, role: 'button' | 'radio' = 'button') =>
  fireEvent.press(screen.getByRole(role, { name }));

/** The same exercise in the app's language, as Practice shows it. */
function shown(): Exercise {
  const lang = i18n.language === 'hy' ? 'hy' : 'en';
  const r = getLessons('simple-bible', lang, 'development');
  const e = r.ok
    ? r.value.flatMap((x) => x.lesson.exercises).find((x) => x.id === exercise.id)
    : undefined;
  if (!e) throw new Error('exercise not found');
  return e;
}

function rightOption(e: Exercise = shown()): string {
  if (e.type === 'true_false') return i18n.t(e.answer ? 'lesson.true' : 'lesson.false');
  if (e.type === 'multiple_choice' || e.type === 'fill_gap') return e.options[e.answer] ?? '';
  throw new Error('not a pick-one exercise');
}

/** A lesson finished on `date` (Yerevan) with this exercise wrong. */
function wrongOn(date: string) {
  useProgress.setState({
    results: [
      fakeResult({
        lessonId: lesson.id,
        localDate: localDate(date),
        finishedAt: `${date}T08:04:00.000Z`,
        wrongExerciseIds: [exercise.id],
      }),
    ],
  });
}

const home = () =>
  render(<HomeScreen onOpenLesson={() => {}} onOpenPractice={() => {}} onOpenCourses={() => {}} />);

describe('Practice (S15)', () => {
  beforeEach(() => {
    setClockForTests({
      now: () => new Date('2027-01-12T15:00:00Z'),
      timeZone: () => 'Asia/Yerevan',
    });
    useAccount.setState({ ...SIGNED_OUT });
    useServer.getState().resetAll();
    useSettings.setState({
      ...DEFAULT_SETTINGS,
      onboardingDone: true,
      activeCourses: [
        { courseId: 'simple-bible', addedAt: '2027-01-11T08:00:00.000Z', active: true },
      ],
    });
  });
  afterEach(() => setUiLanguage('en'));

  it('R16, R20: Home shows "Practice · 1 due" the day after a wrong answer, not the same day', async () => {
    wrongOn('2027-01-12');
    await home();
    expect(screen.queryByRole('button', { name: /^Practice/ })).toBeNull();
    wrongOn('2027-01-11');
    await home();
    expect(screen.getByRole('button', { name: 'Practice · 1 due' })).toBeTruthy();
  });

  it('D88: Practice accepts the next choice while feedback exits', async () => {
    jest.useFakeTimers();
    try {
      const ids = lesson.exercises
        .filter(
          (e) => e.type === 'multiple_choice' || e.type === 'true_false' || e.type === 'fill_gap',
        )
        .map((e) => e.id);
      useProgress.setState({
        results: [
          fakeResult({
            lessonId: lesson.id,
            localDate: localDate('2027-01-11'),
            finishedAt: '2027-01-11T08:04:00.000Z',
            wrongExerciseIds: ids,
          }),
        ],
      });
      await render(
        <SheetHost>
          <PracticeScreen onExit={jest.fn()} random={() => 0} moments={quietMoments} />
        </SheetHost>,
      );
      const choose = () => fireEvent.press(screen.getAllByRole('radio')[0]!);
      await choose();
      await tap('Check');
      await tap(/^(Continue|Got it)$/);
      await choose();
      expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('R20: a removed course has nothing due', async () => {
    wrongOn('2027-01-11');
    useSettings.setState({
      activeCourses: [
        { courseId: 'simple-bible', addedAt: '2027-01-11T08:00:00.000Z', active: false },
      ],
    });
    await home();
    expect(screen.queryByRole('button', { name: /^Practice/ })).toBeNull();
  });

  it("D96: a mistake from a person's lesson is due in a course not added, which stays not added", async () => {
    // sb-1-02 is one of Adam and Eve's lessons; sb-1-01 belongs to no person.
    const personLesson = (() => {
      const r = getLessons('simple-bible', 'en', 'development');
      const l = r.ok ? r.value.find((e) => e.lesson.id === 'sb-1-02')?.lesson : undefined;
      if (!l) throw new Error('sb-1-02 is not bundled');
      return l;
    })();
    const notAdded = [
      { courseId: 'deeper-bible', addedAt: '2027-01-11T08:00:00.000Z', active: true },
    ];
    useSettings.setState({ activeCourses: notAdded });
    useProgress.setState({
      results: [
        fakeResult({
          clientResultId: 'person',
          lessonId: personLesson.id,
          localDate: localDate('2027-01-11'),
          finishedAt: '2027-01-11T08:04:00.000Z',
          wrongExerciseIds: [personLesson.exercises[0]?.id ?? ''],
        }),
        fakeResult({
          clientResultId: 'road',
          lessonId: lesson.id,
          localDate: localDate('2027-01-11'),
          finishedAt: '2027-01-11T07:04:00.000Z',
          wrongExerciseIds: [exercise.id],
        }),
      ],
    });
    await home();
    // Only the person lesson's mistake: Simple Bible's own lesson stays out.
    expect(screen.getByRole('button', { name: 'Practice · 1 due' })).toBeTruthy();
    await render(<PracticeScreen onExit={() => {}} random={() => 0} moments={quietMoments} />);
    expect(screen.getByText(i18n.t('practice.header', { count: 1 }))).toBeTruthy();
    expect(useSettings.getState().activeCourses).toEqual(notAdded);
  });

  it.each(['en', 'hy'] as const)(
    'R17, R19: the due item is asked, then saved as one Practice result (%s)',
    async (lang) => {
      setUiLanguage(lang);
      wrongOn('2027-01-11');
      const onExit = jest.fn();
      await render(<PracticeScreen onExit={onExit} random={() => 0} moments={quietMoments} />);
      expect(screen.getByText(i18n.t('practice.header', { count: 1 }))).toBeTruthy();
      expect(screen.getByText(i18n.t('practice.start'))).toBeTruthy();

      await tap(new RegExp(`^${escape(rightOption())},`), 'radio');
      await tap(i18n.t('common.check'));
      await tap(i18n.t('common.continue'));

      expect(screen.getByText(i18n.t('practice.strengthened', { count: 1 }))).toBeTruthy();
      const saved = useProgress.getState().results.find((r) => r.kind === 'practice');
      expect(saved).toMatchObject({
        kind: 'practice',
        courseId: 'simple-bible',
        lessonId: null,
        localDate: '2027-01-12',
        estMinutes: 1,
        exerciseCount: 1,
        practiceAnswers: [{ exerciseId: exercise.id, correct: true }],
        sync: 'local',
      });
      await tap(i18n.t('common.continue'));
      expect(onExit).toHaveBeenCalled();
    },
  );

  it.each(['en', 'hy'] as const)(
    'R16, D64: wrong feedback explains without a lesson repeat (%s)',
    async (lang) => {
      setUiLanguage(lang);
      wrongOn('2027-01-11');
      await render(<PracticeScreen onExit={jest.fn()} random={() => 0} moments={quietMoments} />);
      const e = shown();
      const wrong =
        e.type === 'true_false'
          ? i18n.t(e.answer ? 'lesson.false' : 'lesson.true')
          : e.type === 'multiple_choice' || e.type === 'fill_gap'
            ? e.options.find((_, i) => i !== e.answer)
            : undefined;
      if (!wrong) throw new Error('No alternative');
      await tap(new RegExp('^' + escape(wrong) + ','), 'radio');
      await tap(i18n.t('common.check'));
      expect(screen.getByText(i18n.t('lesson.notQuite'))).toBeOnTheScreen();
      expect(screen.getByText(e.explain)).toBeOnTheScreen();
      expect(screen.queryByText(i18n.t('lesson.comesBack'))).toBeNull();
      await tap(i18n.t('lesson.gotIt'));
      expect(
        useProgress.getState().results.find((r) => r.kind === 'practice')?.practiceAnswers,
      ).toEqual([{ exerciseId: e.id, correct: false }]);
    },
  );

  it('R18: after a right answer the item is due in 3 days, so Home hides Practice', async () => {
    wrongOn('2027-01-11');
    await render(<PracticeScreen onExit={() => {}} random={() => 0} moments={quietMoments} />);
    await tap(new RegExp(`^${escape(rightOption())},`), 'radio');
    await tap(i18n.t('common.check'));
    await tap(i18n.t('common.continue'));
    await home();
    expect(screen.queryByRole('button', { name: /^Practice/ })).toBeNull();
  });

  it('S15: with nothing due, Practice says so kindly', async () => {
    useProgress.setState({ results: [] });
    await render(<PracticeScreen onExit={() => {}} />);
    expect(screen.getByText(i18n.t('practice.empty'))).toBeTruthy();
  });
});
