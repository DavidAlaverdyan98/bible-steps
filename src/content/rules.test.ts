import type { ContentChannel } from '@/config/parseEnv';

import { approvedMeta, coursePath, fakeCourse, fakeLesson, fakeRussianLessons, lessonPath } from './fixtures';
import { countSentences, formatIssue, validateContent, type ContentFile } from './rules';

type Json = Record<string, unknown>;

function check(lessons: Json[], options: { channel?: ContentChannel; courses?: Json[]; locales?: ContentFile[]; paths?: Record<number, string> } = {}) {
  const courses = options.courses ?? [fakeCourse()];
  const files: ContentFile[] = [
    ...courses.map((c) => ({ path: coursePath(String(c.id)), data: c })),
    ...lessons.map((l, i) => ({ path: options.paths?.[i] ?? lessonPath(l), data: l })),
  ];
  const issues = validateContent({ files, locales: options.locales ?? [], channel: options.channel ?? 'development' });
  return {
    errors: issues.filter((i) => i.level === 'error').map(formatIssue),
    warnings: issues.filter((i) => i.level === 'warning').map(formatIssue),
  };
}

/** One lesson with `field` replaced; returns its error lines. */
function errorsWith(overrides: Json) {
  return check([fakeLesson(overrides)]).errors;
}

function withPrompt(prompt: string): Json {
  const lesson = fakeLesson();
  const [first, ...rest] = lesson.exercises as Json[];
  return { exercises: [{ ...first, prompt }, ...rest] };
}

describe('validateContent', () => {
  it('passes valid fake content', () => {
    expect(check([fakeLesson()])).toEqual({ errors: [], warnings: [] });
  });

  it('prints "path › field: message"', () => {
    expect(errorsWith({ estMinutes: 9 })).toEqual([
      'content/courses/fake-course/en/level-1/fc-1-01.json › estMinutes: must be 3–5',
    ]);
  });

  describe('R14: no chapter and verse numbers on screen', () => {
    it.each(['See 2:14 for more.', 'Read 3 : 16 today.', 'Armenian 2։14 style.', 'Dotted 2.14 style.'])(
      'flags "%s"',
      (prompt) => {
        expect(errorsWith(withPrompt(prompt))).toEqual([
          expect.stringContaining('exercises.0.prompt: looks like a chapter and verse number'),
        ]);
      },
    );

    it('R14, D67: a level\'s "about" sentence is checked like any other text; it is optional', () => {
      const about = (en: string) =>
        fakeCourse({
          levels: [
            { level: 1, title: { hy: 'Առաջին', en: 'First', ru: 'Первый' }, about: { hy: 'Մի նախադասություն։', en, ru: 'Одно предложение.' } },
          ],
        });
      expect(check([fakeLesson()], { courses: [about('Stories of the early church.')] }).errors).toEqual([]);
      expect(check([fakeLesson()], { courses: [about('Read 3:16 first.')] }).errors).toEqual([
        expect.stringContaining('levels.0.about.en: looks like a chapter and verse number'),
      ]);
    });

    it('R14: passageLabel has no digits at all', () => {
      expect(errorsWith({ passageLabel: 'The fake story in part 2' })).toEqual([
        expect.stringContaining('passageLabel: must describe the passage in words, without digits'),
      ]);
    });
  });

  describe('no Scripture quoted from memory', () => {
    it.each([
      ['straight quotes', '"one two three four five six seven eight nine ten eleven twelve thirteen"'],
      ['Armenian quotes', '«մեկ երկու երեք չորս հինգ վեց յոթ ութ ինը տասը տասնմեկ տասներկու տասներեք»'],
      ['curly quotes', '“one two three four five six seven eight nine ten eleven twelve thirteen”'],
    ])('a quotation over 12 words in %s is an error', (_name, quote) => {
      expect(errorsWith(withPrompt(`He said ${quote} once.`))).toEqual([
        expect.stringContaining('quotes 13 words; summarise instead of quoting'),
      ]);
    });

    it('a short quotation is a warning for the reviewer', () => {
      const { errors, warnings } = check([fakeLesson(withPrompt('He said "a short fake line" once.'))]);
      expect(errors).toEqual([]);
      expect(warnings).toEqual([expect.stringContaining('short quotation "a short fake line": check it is not Bible text')]);
    });
  });

  describe("no other app's name", () => {
    it.each(['Like Duolingo, but slower.', 'like DUOLINGO.', 'Try kahoot!'])('flags "%s"', (prompt) => {
      expect(errorsWith(withPrompt(prompt))).toEqual([expect.stringContaining('must not name another app')]);
    });

    it.each(['Babbelfish swim.', 'Remembering is good.', 'Busuuk is not a word.'])('ignores "%s" (whole words only)', (prompt) => {
      expect(errorsWith(withPrompt(prompt))).toEqual([]);
    });

    it('checks every string, meta included', () => {
      expect(errorsWith({ meta: { author: 'Copied from Memrise', reviewedBy: [] } })).toEqual([
        expect.stringContaining('meta.author: must not name another app ("Memrise")'),
      ]);
    });

    it('also checks the app translation files', () => {
      const { errors } = check([], { locales: [{ path: 'src/i18n/locales/en.json', data: { a: { b: 'Better than Quizlet' } } }] });
      expect(errors).toEqual(['src/i18n/locales/en.json › a.b: must not name another app ("Quizlet")']);
    });
  });

  describe('app translation files', () => {
    it('R14: no verse numbers and clean text in src/i18n/locales', () => {
      const locales = [{ path: 'src/i18n/locales/en.json', data: { a: 'See 2:14', b: 'Two  spaces' } }];
      expect(check([], { locales }).errors).toEqual([
        'src/i18n/locales/en.json › a: looks like a chapter and verse number; describe the passage in words (R14)',
        'src/i18n/locales/en.json › b: has a double space',
      ]);
    });
  });

  describe('clean text', () => {
    it.each([
      [' Leading space', 'has spaces at the start or end'],
      ['Trailing space ', 'has spaces at the start or end'],
      ['Double  space', 'has a double space'],
      ['   ', 'must not be empty'],
    ])('flags "%s"', (title, message) => {
      expect(errorsWith({ title })).toEqual(expect.arrayContaining([expect.stringContaining(`title: ${message}`)]));
    });
  });

  describe('summary', () => {
    it.each([
      ['One sentence only.', 1],
      ['One. Two. Three. Four.', 4],
    ])('flags "%s"', (summary, n) => {
      expect(errorsWith({ summary })).toEqual([expect.stringContaining(`summary: must have 2–3 sentences (found ${n})`)]);
    });

    it('counts a sentence that ends inside quotes', () => {
      expect(countSentences('He said “Go.” Then he left.')).toBe(2);
      expect(countSentences('Նա ասաց «Գնա։» Հետո գնաց։')).toBe(2);
    });

    it('counts the Armenian full stop', () => {
      expect(countSentences('Առաջին նախադասություն։ Երկրորդը՞ այստեղ է։')).toBe(2);
      expect(countSentences('One? Two! Three…')).toBe(3);
    });
  });

  describe('files sit where their content says', () => {
    it('D17: lesson id, file name, folder, course and level must agree', () => {
      const lesson = fakeLesson({ id: 'fc-1-01', position: 2 });
      expect(check([lesson], { paths: { 0: 'content/courses/other/hy/level-2/wrong.json' } }).errors).toEqual([
        expect.stringContaining('course: must equal the folder name "other"'),
        expect.stringContaining('lang: must equal the folder name "hy"'),
        expect.stringContaining('level: must equal the folder level-2'),
        expect.stringContaining('id: must equal the file name "wrong"'),
        expect.stringContaining('id: must be fc-1-02 (course code, level, position)'),
        expect.stringContaining('positions must run 1, 2, 3…'),
      ]);
    });

    it('a lesson needs an existing course and level', () => {
      expect(check([fakeLesson({ id: 'fc-2-01', level: 2 })]).errors).toEqual([
        expect.stringContaining('level: level 2 is not in fake-course/course.json'),
      ]);
      expect(check([fakeLesson()], { courses: [] }).errors).toEqual([
        expect.stringContaining('course: no course.json for "fake-course"'),
      ]);
    });

    it('course id equals its folder, and codes are unique', () => {
      const files: ContentFile[] = [
        { path: 'content/courses/folder-a/course.json', data: fakeCourse({ id: 'folder-b' }) },
        { path: 'content/courses/second/course.json', data: fakeCourse({ id: 'second' }) },
      ];
      const errors = validateContent({ files, locales: [], channel: 'development' }).map(formatIssue);
      expect(errors).toEqual([
        'content/courses/folder-a/course.json › id: must equal the folder name "folder-a"',
        'content/courses/second/course.json › code: "fc" is already used by folder-b',
      ]);
    });

    it('positions run 1, 2, 3… without gaps', () => {
      const lessons = [fakeLesson(), fakeLesson({ id: 'fc-1-03', position: 3 })];
      expect(check(lessons).errors).toEqual([
        'content/courses/fake-course/en/level-1 › position: positions must run 1, 2, 3… without gaps or repeats (found 1, 3)',
      ]);
    });

    it('D17: an id used twice in one language is an error', () => {
      const files: ContentFile[] = [
        { path: coursePath(), data: fakeCourse() },
        { path: lessonPath(fakeLesson()), data: fakeLesson() },
        { path: lessonPath(fakeLesson()), data: fakeLesson() },
      ];
      const errors = validateContent({ files, locales: [], channel: 'development' }).map(formatIssue);
      expect(errors).toEqual(
        expect.arrayContaining([expect.stringContaining('id: "fc-1-01" is used twice in en')]),
      );
    });

    it('an unexpected file is an error', () => {
      const files = [{ path: 'content/courses/fake-course/notes.json', data: {} }];
      expect(validateContent({ files, locales: [], channel: 'development' })[0]?.message).toContain('unexpected file');
    });

    it('a schema error names the file and field', () => {
      expect(errorsWith({ passageRef: { book: 'XYZ', chapter: 1, verses: '1' } })).toEqual([
        expect.stringContaining('fc-1-01.json › passageRef.book: must be a USFM book code'),
      ]);
    });
  });

  describe('D17: languages match', () => {
    it('D17, D99: every language has the English exercise ids and types in the same order', () => {
      const en = fakeLesson();
      const exercises = en.exercises as Json[];
      const swapped = [exercises[1], exercises[0], ...exercises.slice(2)];
      const hy = fakeLesson({ lang: 'hy', exercises: swapped });
      expect(check([en, hy]).errors).toEqual([
        expect.stringContaining('hy/level-1/fc-1-01.json › exercises: must have the same exercise ids and types, in the same order, as the en version'),
      ]);
      const [ru] = fakeRussianLessons({ exercises: swapped });
      expect(check([en, ru ?? {}]).errors).toEqual([
        expect.stringContaining('ru/level-1/fc-1-01.json › exercises: must have the same exercise ids and types'),
      ]);
      expect(check([en, fakeLesson({ lang: 'hy' }), ...fakeRussianLessons().slice(0, 1)]).errors).toEqual([]);
    });

    it('D99: Russian lesson files with the same ids as hy and en are valid', () => {
      const ids = ['fc-1-01', 'fc-1-02'];
      const en = ids.map((id, i) => fakeLesson({ id, position: i + 1 }));
      const hy = ids.map((id, i) => fakeLesson({ id, position: i + 1, lang: 'hy' }));
      expect(check([...en, ...hy, ...fakeRussianLessons()])).toEqual({ errors: [], warnings: [] });
    });
  });

  describe('R23, D32, D39: production', () => {
    const approved = (lang: string) => fakeLesson({ lang, status: 'approved', meta: approvedMeta });

    it('D39, D99: an approved lesson needs an approved version in every other language', () => {
      expect(check([approved('en')], { channel: 'production' }).errors).toEqual([
        expect.stringContaining('status: approved here but missing in hy'),
        expect.stringContaining('status: approved here but missing in ru'),
      ]);
      expect(check([approved('en'), fakeLesson({ lang: 'hy' }), approved('ru')], { channel: 'production' }).errors).toEqual([
        expect.stringContaining('en/level-1/fc-1-01.json › status: approved here but "draft" in hy'),
        expect.stringContaining('ru/level-1/fc-1-01.json › status: approved here but "draft" in hy'),
      ]);
      expect(check([approved('en'), approved('hy'), approved('ru')], { channel: 'production' }).errors).toEqual([]);
    });

    it('D99: production fails while a lesson approved in hy and en has no Russian version', () => {
      const { errors } = check([approved('en'), approved('hy')], { channel: 'production' });
      expect(errors).toEqual([
        expect.stringContaining('en/level-1/fc-1-01.json › status: approved here but missing in ru'),
        expect.stringContaining('hy/level-1/fc-1-01.json › status: approved here but missing in ru'),
      ]);
      expect(check([approved('en'), approved('hy')], { channel: 'development' }).errors).toEqual([]);
    });

    it('D32: development allows a lesson in one language only', () => {
      expect(check([approved('en')], { channel: 'development' }).errors).toEqual([]);
    });

    it('R23: drafts are not errors in production (the loader hides them)', () => {
      expect(check([fakeLesson()], { channel: 'production' }).errors).toEqual([]);
    });

    it('D30: TODO-HY fails production, in content and in translations', () => {
      const locales = [{ path: 'src/i18n/locales/hy.json', data: { home: { title: 'TODO-HY' } } }];
      const lesson = fakeLesson({ lang: 'hy', title: 'TODO-HY title' });
      expect(check([lesson], { channel: 'production', locales }).errors).toEqual([
        expect.stringContaining('fc-1-01.json › title: TODO-HY placeholder is not allowed in production (D30)'),
        'src/i18n/locales/hy.json › home.title: TODO-HY placeholder is not allowed in production (D30)',
      ]);
    });

    it('D30, D99: TODO-RU fails production too', () => {
      const locales = [{ path: 'src/i18n/locales/ru.json', data: { home: { title: 'TODO-RU' } } }];
      const [lesson] = fakeRussianLessons({ title: 'TODO-RU название' });
      expect(check([lesson ?? {}], { channel: 'production', locales }).errors).toEqual([
        expect.stringContaining('fc-1-01.json › title: TODO-RU placeholder is not allowed in production (D30)'),
        'src/i18n/locales/ru.json › home.title: TODO-RU placeholder is not allowed in production (D30)',
      ]);
    });

    it.each<ContentChannel>(['development', 'preview'])('D30: TODO-HY is only a warning in %s', (channel) => {
      const { errors, warnings } = check([fakeLesson({ title: 'TODO-HY title' })], { channel });
      expect(errors).toEqual([]);
      expect(warnings).toEqual([expect.stringContaining('TODO-HY placeholder: translate before a store build')]);
    });
  });
});

describe('D69: the test course', () => {
  const testCourse = fakeCourse({ id: 'test-course', code: 'tst' });
  const lesson = fakeLesson({ id: 'tst-1-01', course: 'test-course' });

  it('D69: is allowed on the development channel', () => {
    expect(check([lesson], { courses: [testCourse] }).errors).toEqual([]);
  });

  it.each(['preview', 'production'] as const)('D69: is an error on the %s channel', (channel) => {
    const { errors } = check([lesson], { courses: [testCourse], channel });
    expect(errors).toContain(
      `content/courses/test-course/course.json: the test course must never be on the ${channel} channel (D69)`,
    );
    expect(errors.filter((e) => e.includes('(D69)'))).toHaveLength(2);
  });
});
