import { fireEvent, render, screen } from '@testing-library/react-native';

import { SIGNED_OUT, useAccount } from '@/state/account';
import { useCourseChoice } from '@/state/course';
import { useProgress } from '@/state/progress';
import { DEFAULT_SETTINGS, useSettings } from '@/state/settings';
import { fakeResult } from '@/state/testing';

import { HomeScreen } from '../home/HomeScreen';
import { CourseScreen } from './CourseScreen';
import { CoursesScreen } from './CoursesScreen';

jest.mock('@/config/env', () => ({
  ...jest.requireActual<typeof import('@/config/env')>('@/config/env'),
  env: { contentChannel: 'development', feedbackUrl: undefined },
}));

// Two made-up courses (never Scripture): Simple Bible with two lessons, Deeper Bible with one.
jest.mock('@/content/generated/bundled', () => {
  const { fakeCourse, fakeLesson } =
    jest.requireActual<typeof import('@/content/fixtures')>('@/content/fixtures');
  return {
    bundledCourses: [
      fakeCourse({ id: 'simple-bible', code: 'sb', title: { hy: 'Պարզ', en: 'Simple Bible' } }),
      fakeCourse({
        id: 'deeper-bible',
        code: 'db',
        order: 2,
        title: { hy: 'Խորը', en: 'Deeper Bible' },
        description: { hy: 'Նկարագրություն։', en: 'Books and background.' },
      }),
    ],
    bundledLessons: [
      fakeLesson({ id: 'sb-1-01', course: 'simple-bible', title: 'Fake lesson one' }),
      fakeLesson({ id: 'sb-1-02', course: 'simple-bible', position: 2, title: 'Fake lesson two' }),
      fakeLesson({ id: 'db-1-01', course: 'deeper-bible', title: 'Fake deeper lesson' }),
    ],
  };
});

const T1 = '2027-01-01T10:00:00.000Z';
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const active = () =>
  useSettings
    .getState()
    .activeCourses.filter((c) => c.active)
    .map((c) => c.courseId);

beforeEach(() => {
  useSettings.setState({ ...DEFAULT_SETTINGS, onboardingDone: true });
  useProgress.setState({ results: [] });
  useAccount.setState({ ...SIGNED_OUT });
  useCourseChoice.setState({ courseId: null });
});

describe('Courses (S14)', () => {
  it('R2, R3, R6: every course can be added, as many as you like', async () => {
    await render(<CoursesScreen onOpenCourse={() => {}} />);
    expect(screen.getByText('Books and background.')).toBeOnTheScreen();
    await press('Add Simple Bible');
    await press('Add Deeper Bible');
    expect(active()).toEqual(['simple-bible', 'deeper-bible']);
    expect(screen.getByRole('button', { name: 'Continue Deeper Bible' })).toBeOnTheScreen();
  });

  it('R5: removing and adding again keeps the progress', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useProgress.setState({
      results: [fakeResult({ courseId: 'simple-bible', lessonId: 'sb-1-01' })],
    });
    const onOpenCourse = jest.fn();
    await render(<CoursesScreen onOpenCourse={onOpenCourse} />);
    expect(screen.getByText('1 of 2 lessons done')).toBeOnTheScreen();
    await press('Continue Simple Bible');
    expect(onOpenCourse).toHaveBeenCalledWith('simple-bible');

    const remove = screen.getByRole('button', { name: 'Remove Simple Bible from my courses' });
    expect(remove.props.accessibilityHint).toBe('Your progress is kept.');
    await press('Remove Simple Bible from my courses');
    expect(active()).toEqual([]);
    expect(screen.getByText('1 of 2 lessons done')).toBeOnTheScreen();
    await press('Add Simple Bible');
    expect(active()).toEqual(['simple-bible']);
    expect(screen.getByText('1 of 2 lessons done')).toBeOnTheScreen();
    expect(useProgress.getState().results).toHaveLength(1);
  });
});

describe('switching course on Home (S04)', () => {
  it('R9: Home shows one course and switches to another active one', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().addCourse('deeper-bible', '2027-01-02T10:00:00.000Z');
    await render(<HomeScreen onOpenLesson={() => {}} onOpenCourses={() => {}} />);
    expect(screen.getByRole('button', { name: 'Continue: Fake lesson one' })).toBeOnTheScreen();
    await press('Simple Bible. Switch course');
    expect(screen.getByRole('header', { name: 'Your courses' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Simple Bible, shown now' })).toBeOnTheScreen();
    await press('Deeper Bible');
    expect(screen.getByRole('button', { name: 'Continue: Fake deeper lesson' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Deeper Bible. Switch course' })).toBeOnTheScreen();
  });

  it('R5: with every course removed, Home points to the catalog', async () => {
    useSettings.getState().addCourse('simple-bible', T1);
    useSettings.getState().removeCourse('simple-bible');
    const onOpenCourses = jest.fn();
    await render(<HomeScreen onOpenLesson={() => {}} onOpenCourses={onOpenCourses} />);
    expect(screen.getByText('Pick a course to keep learning.')).toBeOnTheScreen();
    await press('See courses');
    expect(onOpenCourses).toHaveBeenCalled();
  });
});

describe('a course (S05)', () => {
  it('R2, R3: a course not in my courses offers Add; then Continue', async () => {
    const onOpenLesson = jest.fn();
    await render(
      <CourseScreen courseId="deeper-bible" onOpenLesson={onOpenLesson} onBack={() => {}} />,
    );
    expect(screen.getByRole('header', { name: 'Deeper Bible' })).toBeOnTheScreen();
    await press('Add this course');
    expect(active()).toEqual(['deeper-bible']);
    await press('Continue: Fake deeper lesson');
    expect(onOpenLesson).toHaveBeenCalledWith('db-1-01');
  });

  it('an unknown course says so and offers the way back', async () => {
    const onBack = jest.fn();
    await render(<CourseScreen courseId="nope" onOpenLesson={() => {}} onBack={onBack} />);
    expect(screen.getByText('This course is not available.')).toBeOnTheScreen();
    await press('Back');
    expect(onBack).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Continue/ })).toBeNull();
  });
});
