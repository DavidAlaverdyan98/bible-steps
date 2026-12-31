/* Fake content for tests: obviously made-up text, never Scripture. */

type Json = Record<string, unknown>;

export function fakeCourse(overrides: Json = {}): Json {
  return {
    id: 'fake-course',
    code: 'fc',
    title: { hy: 'Կեղծ դասընթաց', en: 'Fake course', ru: 'Учебный курс' },
    description: { hy: 'Փորձնական նկարագրություն։', en: 'A test description.', ru: 'Тестовое описание.' },
    order: 1,
    levels: [{ level: 1, title: { hy: 'Առաջին մակարդակ', en: 'First level', ru: 'Первый уровень' } }],
    ...overrides,
  };
}

export function fakeExercises(lessonId: string): Json[] {
  return [
    { id: `${lessonId}-e1`, type: 'multiple_choice', prompt: 'Fake prompt one?', options: ['Alpha', 'Beta', 'Gamma'], answer: 1, explain: 'Beta is the fake answer.' },
    { id: `${lessonId}-e2`, type: 'true_false', statement: 'Fake statement two.', answer: true, explain: 'It is true in this test.' },
    { id: `${lessonId}-e3`, type: 'match_pairs', prompt: 'Match the fake pairs.', pairs: [{ left: 'Red', right: 'Apple' }, { left: 'Yellow', right: 'Banana' }, { left: 'Green', right: 'Lime' }], explain: 'Colours of fruit.' },
    { id: `${lessonId}-e4`, type: 'order_events', prompt: 'Put the fake steps in order.', items: ['Wake up', 'Eat breakfast', 'Go out'], explain: 'A fake morning.' },
    { id: `${lessonId}-e5`, type: 'fill_gap', text: 'The fake word is ___.', options: ['blue', 'loud'], answer: 0, explain: 'Blue fits the test.' },
  ];
}

export function fakeLesson(overrides: Json = {}): Json {
  const id = typeof overrides.id === 'string' ? overrides.id : 'fc-1-01';
  return {
    id,
    course: 'fake-course',
    lang: 'en',
    level: 1,
    position: 1,
    version: 1,
    status: 'draft',
    title: 'A fake lesson',
    passageLabel: 'A made-up passage for tests',
    passageRef: { book: 'LUK', chapter: 2, verses: '1-5' },
    estMinutes: 4,
    summary: 'This is a fake summary. It has two sentences.',
    exercises: fakeExercises(id),
    reflection: 'A fake question?',
    meta: { author: 'Test', reviewedBy: [] },
    ...overrides,
  };
}

export const approvedMeta = { author: 'Test', reviewedBy: ['Reviewer'], approvedAt: '2027-03-01' };

/** The path a lesson file would have on disk. */
export function lessonPath(lesson: Json): string {
  return `content/courses/${String(lesson.course)}/${String(lesson.lang)}/level-${String(lesson.level)}/${String(lesson.id)}.json`;
}

export const coursePath = (id = 'fake-course') => `content/courses/${id}/course.json`;

/**
 * D99: two made-up Russian lessons for tests only, with the same ids as `fakeLesson` fc-1-01 and
 * fc-1-02. The real Russian lessons come from translators; never write lesson content in code.
 */
export function fakeRussianLessons(overrides: Json = {}): Json[] {
  return ['fc-1-01', 'fc-1-02'].map((id, i) =>
    fakeLesson({
      id,
      lang: 'ru',
      position: i + 1,
      title: i === 0 ? 'Учебный урок' : 'Второй учебный урок',
      passageLabel: 'Придуманный отрывок для тестов',
      summary: 'Это учебное описание. В нём два предложения.',
      reflection: 'Учебный вопрос?',
      exercises: fakeExercises(id).map((e) => ({ ...e, explain: 'Учебное объяснение.' })),
      ...overrides,
    }),
  );
}
