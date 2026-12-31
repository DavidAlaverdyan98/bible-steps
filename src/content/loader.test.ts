import { approvedMeta, fakeCourse, fakeLesson, fakeRussianLessons } from './fixtures';
import { bundleFor, createContentLoader, emptyCourseMessage, getCourses, getLessons } from './loader';
import { LessonSchema } from './schema';

const approved = (overrides: Record<string, unknown>) =>
  fakeLesson({ status: 'approved', meta: approvedMeta, ...overrides });

const loader = createContentLoader({
  courses: [fakeCourse({ id: 'second', code: 'sc', order: 2 }), fakeCourse()],
  lessons: [
    approved({ id: 'fc-1-02', position: 2, lang: 'en' }),
    approved({ id: 'fc-1-02', position: 2, lang: 'hy' }),
    fakeLesson({ id: 'fc-1-01', position: 1, lang: 'en' }), // draft, English only
    approved({ id: 'fc-1-03', position: 3, lang: 'hy' }), // Armenian only
  ],
});

const summary = (r: ReturnType<typeof loader.getLessons>) =>
  r.ok ? r.value.map((e) => `${e.lesson.id}/${e.lesson.lang}${e.isDraft ? ' draft' : ''}${e.isFallbackLanguage ? ' fallback' : ''}`) : r.error;

describe('content loader', () => {
  it('lists courses in catalog order', () => {
    const r = loader.getCourses();
    expect(r.ok && r.value.map((c) => c.id)).toEqual(['fake-course', 'second']);
  });

  it('R23: production shows approved lessons only, in order', () => {
    expect(summary(loader.getLessons('fake-course', 'en', 'production'))).toEqual(['fc-1-02/en']);
  });

  it('R23: development shows drafts, marked isDraft, sorted by position', () => {
    expect(summary(loader.getLessons('fake-course', 'en', 'development'))).toEqual([
      'fc-1-01/en draft',
      'fc-1-02/en',
      'fc-1-03/hy fallback',
    ]);
  });

  it('D32: preview falls back to the other language; production never does', () => {
    expect(summary(loader.getLessons('fake-course', 'hy', 'preview'))).toEqual([
      'fc-1-01/en draft fallback',
      'fc-1-02/hy',
      'fc-1-03/hy',
    ]);
    expect(summary(loader.getLessons('fake-course', 'en', 'production'))).not.toContain('fc-1-03/hy fallback');
  });

  it('sorts by level, then position', () => {
    const multi = createContentLoader({
      courses: [fakeCourse({ levels: [{ level: 1, title: { hy: 'Ա', en: 'A', ru: 'А' } }, { level: 2, title: { hy: 'Բ', en: 'B', ru: 'Б' } }] })],
      lessons: [fakeLesson({ id: 'fc-2-01', level: 2 }), fakeLesson({ id: 'fc-1-02', position: 2 }), fakeLesson()],
    });
    expect(summary(multi.getLessons('fake-course', 'en', 'development'))).toEqual([
      'fc-1-01/en draft',
      'fc-1-02/en draft',
      'fc-2-01/en draft',
    ]);
  });

  it('R23, D32: finds one lesson by id, with the same visibility rules', () => {
    const one = (id: string, lang: 'hy' | 'en', channel: 'development' | 'production') => {
      const r = loader.getLesson(id, lang, channel);
      return r.ok ? `${r.value.lesson.id}/${r.value.lesson.lang}${r.value.isFallbackLanguage ? ' fallback' : ''}` : r.error;
    };
    expect(one('fc-1-02', 'hy', 'production')).toBe('fc-1-02/hy');
    expect(one('fc-1-03', 'en', 'development')).toBe('fc-1-03/hy fallback');
    expect(one('fc-1-01', 'en', 'production')).toEqual({ kind: 'unknown-lesson', lessonId: 'fc-1-01' });
    expect(one('zz-9-99', 'en', 'development')).toEqual({ kind: 'unknown-lesson', lessonId: 'zz-9-99' });
  });

  it('returns an error for an unknown course', () => {
    expect(loader.getLessons('nope', 'en', 'development')).toEqual({
      ok: false,
      error: { kind: 'unknown-course', courseId: 'nope' },
    });
  });

  it('returns an error, not a crash, for invalid files', () => {
    const broken = createContentLoader({ courses: [fakeCourse()], lessons: [{ id: 'nonsense' }] });
    const r = broken.getLessons('fake-course', 'en', 'development');
    expect(!r.ok && r.error.kind).toBe('invalid-content');
    expect(broken.getCourses().ok).toBe(false);
    const badCourse = createContentLoader({ courses: [{}], lessons: [] });
    expect(badCourse.getCourses().ok).toBe(false);
  });

  it('D32: in Armenian, the bundled lessons are Armenian, not a fallback', () => {
    const r = getLessons('simple-bible', 'hy', 'development');
    expect(r.ok && r.value.map((e) => `${e.lesson.id}/${e.lesson.lang}${e.isFallbackLanguage ? ' fallback' : ''}`)).toEqual([
      'sb-1-01/hy',
      'sb-1-02/hy',
      'sb-1-03/hy',
      'sb-1-04/hy',
      'sb-1-05/hy',
    ]);
  });

  it('R22: the bundled level 1 loads, with the five Simple Bible lessons in development', () => {
    const courses = getCourses();
    expect(courses.ok && courses.value.map((c) => c.id)).toEqual(['simple-bible', 'deeper-bible']);
    const r = getLessons('simple-bible', 'en', 'development');
    expect(r.ok && r.value.map((e) => e.lesson.id)).toEqual(['sb-1-01', 'sb-1-02', 'sb-1-03', 'sb-1-04', 'sb-1-05']);
  });

  it('R22: downloaded levels join the bundled level 1, in order; the bundle wins on a clash', () => {
    const merged = createContentLoader({
      courses: [fakeCourse()],
      lessons: [fakeLesson({ id: 'fc-1-01' })],
    });
    merged.setDownloaded([
      LessonSchema.parse(fakeLesson({ id: 'fc-2-02', level: 2, position: 2 })),
      LessonSchema.parse(fakeLesson({ id: 'fc-2-01', level: 2, position: 1 })),
      // A level-1 lesson in a pack is ignored: level 1 ships inside the app.
      LessonSchema.parse(fakeLesson({ id: 'fc-1-01', title: 'Not this one' })),
    ]);
    const r = merged.getLessons('fake-course', 'en', 'development');
    expect(r.ok && r.value.map((e) => `${e.lesson.id}:${e.lesson.title}`)).toEqual([
      'fc-1-01:A fake lesson',
      'fc-2-01:A fake lesson',
      'fc-2-02:A fake lesson',
    ]);
    const one = merged.getLesson('fc-2-02', 'en', 'development');
    expect(one.ok && one.value.lesson.level).toBe(2);
    merged.setDownloaded([]);
    expect(merged.getLesson('fc-2-02', 'en', 'development').ok).toBe(false);
  });

  it('R23: production hides downloaded drafts too', () => {
    const merged = createContentLoader({ courses: [fakeCourse()], lessons: [] });
    merged.setDownloaded([LessonSchema.parse(fakeLesson({ id: 'fc-2-01', level: 2 }))]);
    expect(summary(merged.getLessons('fake-course', 'en', 'production'))).toEqual([]);
  });
});

describe('D99: Russian lessons', () => {
  it('D99: a course with no Russian lessons shows none, never the English or Armenian ones', () => {
    for (const channel of ['development', 'preview', 'production'] as const) {
      expect(summary(loader.getLessons('fake-course', 'ru', channel))).toEqual([]);
    }
    expect(loader.languagesOf('fake-course', 'development')).toEqual(['hy', 'en']);
  });

  it('D99: Russian lessons with the same ids are shown; a missing one falls back to English in development', () => {
    const [first] = fakeRussianLessons();
    const withRu = createContentLoader({
      courses: [fakeCourse()],
      lessons: [
        approved({ id: 'fc-1-01', lang: 'hy' }),
        approved({ id: 'fc-1-01', lang: 'en' }),
        approved({ id: 'fc-1-02', position: 2, lang: 'hy' }),
        approved({ id: 'fc-1-02', position: 2, lang: 'en' }),
        { ...first, status: 'approved', meta: approvedMeta },
      ],
    });
    expect(summary(withRu.getLessons('fake-course', 'ru', 'development'))).toEqual([
      'fc-1-01/ru',
      'fc-1-02/en fallback',
    ]);
    expect(summary(withRu.getLessons('fake-course', 'ru', 'production'))).toEqual(['fc-1-01/ru']);
    expect(withRu.languagesOf('fake-course', 'production')).toEqual(['hy', 'en', 'ru']);
  });

  it('D99: the empty course message says the lessons are not ready in this language yet', () => {
    const languages = (id: string) => (id === 'fake-course' ? (['hy', 'en'] as const).slice() : []);
    expect(emptyCourseMessage('fake-course', 'ru', 'development', languages)).toBe('home.notInLanguage');
    expect(emptyCourseMessage('fake-course', 'en', 'development', languages)).toBe('home.noLessons');
    // A course with no lessons in any language is simply coming soon.
    expect(emptyCourseMessage('empty', 'ru', 'development', languages)).toBe('home.noLessons');
  });
});

describe('D69: the test course in the app', () => {
  const app = { courses: ['app course'], lessons: ['app lesson'] };
  const test = { courses: ['test course'], lessons: ['test lesson'] };

  it('D69: joins the app bundle on the development channel only', () => {
    expect(bundleFor('development', app, test)).toEqual({
      courses: ['app course', 'test course'],
      lessons: ['app lesson', 'test lesson'],
    });
    expect(bundleFor('preview', app, test)).toEqual(app);
    expect(bundleFor('production', app, test)).toEqual(app);
  });

  it('D69: is not among the courses here (Jest runs as production)', () => {
    const courses = getCourses();
    expect(courses.ok).toBe(true);
    expect(courses.ok ? courses.value.map((c) => c.id) : []).not.toContain('test-course');
  });
});
