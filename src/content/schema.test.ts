import { fakeLesson, approvedMeta, fakeCourse } from './fixtures';
import { CourseSchema, ExerciseSchema, LessonSchema, PassageRefSchema } from './schema';

function messages(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return (result.error?.issues ?? []).map((i) => `${i.path.join('.')}: ${i.message}`);
}

describe('LessonSchema', () => {
  it('accepts a valid lesson with all five exercise types (R15)', () => {
    expect(LessonSchema.safeParse(fakeLesson()).success).toBe(true);
  });

  it('rejects a misspelt key (strict objects)', () => {
    expect(messages(LessonSchema.safeParse(fakeLesson({ titel: 'x' })))).toEqual([
      expect.stringContaining('titel'),
    ]);
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['bad id', { id: 'sb-01' }, 'id: must look like <code>-<level>-<nn>'],
    ['unknown language', { lang: 'fr' }, 'lang:'],
    ['too short', { estMinutes: 2 }, 'estMinutes: must be 3–5'],
    ['too long', { estMinutes: 6 }, 'estMinutes: must be 3–5'],
    ['unknown status', { status: 'done' }, 'status:'],
    ['too few exercises', { exercises: [] }, 'exercises: needs 5–8 exercises'],
    ['empty title', { title: '' }, 'title: must not be empty'],
  ])('rejects %s', (_name, overrides, expected) => {
    expect(messages(LessonSchema.safeParse(fakeLesson(overrides))).join('\n')).toContain(expected);
  });

  it('R23: an approved lesson needs a reviewer and approvedAt', () => {
    const missing = messages(LessonSchema.safeParse(fakeLesson({ status: 'approved' })));
    expect(missing).toEqual([
      'meta.reviewedBy: an approved lesson needs at least one reviewer',
      'meta.approvedAt: an approved lesson needs approvedAt',
    ]);
    expect(LessonSchema.safeParse(fakeLesson({ status: 'approved', meta: approvedMeta })).success).toBe(true);
  });

  it('D17: exercise ids start with the lesson id and are unique', () => {
    const lesson = fakeLesson();
    const exercises = lesson.exercises as Record<string, unknown>[];
    const renamed = exercises.map((e, i) => (i === 0 ? { ...e, id: 'fc-1-02-e1' } : i === 1 ? { ...e, id: 'fc-1-01-e3' } : e));
    expect(messages(LessonSchema.safeParse({ ...lesson, exercises: renamed }))).toEqual([
      'exercises: exercise ids must all be different',
      'exercises.0.id: must start with fc-1-01-e',
    ]);
  });
});

describe('ExerciseSchema (R15)', () => {
  const base = { id: 'fc-1-01-e1', explain: 'Why.' };
  it.each<[string, Record<string, unknown>, string]>([
    ['one option', { type: 'multiple_choice', prompt: 'P', options: ['A'], answer: 0 }, 'needs 2–4 options'],
    ['five options', { type: 'multiple_choice', prompt: 'P', options: ['A', 'B', 'C', 'D', 'E'], answer: 0 }, 'needs 2–4 options'],
    ['repeated options', { type: 'multiple_choice', prompt: 'P', options: ['A', 'A'], answer: 0 }, 'options must all be different'],
    ['answer out of range', { type: 'multiple_choice', prompt: 'P', options: ['A', 'B'], answer: 2 }, 'answer: must point to one of the options'],
    ['true/false answer not boolean', { type: 'true_false', statement: 'S', answer: 'yes' }, 'answer'],
    ['two pairs', { type: 'match_pairs', prompt: 'P', pairs: [{ left: 'a', right: 'b' }, { left: 'c', right: 'd' }] }, 'needs 3–5 pairs'],
    ['repeated left', { type: 'match_pairs', prompt: 'P', pairs: [{ left: 'a', right: 'b' }, { left: 'a', right: 'd' }, { left: 'e', right: 'f' }] }, 'left items must all be different'],
    ['repeated right', { type: 'match_pairs', prompt: 'P', pairs: [{ left: 'a', right: 'b' }, { left: 'c', right: 'b' }, { left: 'e', right: 'f' }] }, 'right items must all be different'],
    ['two events', { type: 'order_events', prompt: 'P', items: ['a', 'b'] }, 'needs 3–6 items'],
    ['repeated events', { type: 'order_events', prompt: 'P', items: ['a', 'a', 'b'] }, 'items must all be different'],
    ['no gap', { type: 'fill_gap', text: 'No gap here.', options: ['a', 'b'], answer: 0 }, 'must contain exactly one ___'],
    ['two gaps', { type: 'fill_gap', text: '___ and ___.', options: ['a', 'b'], answer: 0 }, 'must contain exactly one ___'],
    ['unknown type', { type: 'essay', prompt: 'P' }, 'type'],
    ['exercise number 0', { id: 'fc-1-01-e0', type: 'true_false', statement: 'S', answer: true }, 'id: must look like <lessonId>-e<n>'],
  ])('rejects %s', (_name, exercise, expected) => {
    expect(messages(ExerciseSchema.safeParse({ ...base, ...exercise })).join('\n')).toContain(expected);
  });
});

describe('PassageRefSchema', () => {
  it.each(['5', '1-5', '1-5,7', '1,3,5-9'])('accepts verses %s', (verses) => {
    expect(PassageRefSchema.safeParse({ book: 'MAT', chapter: 3, verses }).success).toBe(true);
  });

  it.each([
    ['verses', { book: 'LUK', chapter: 2, verses: '1–5' }, 'must look like 5, 1-5 or 1-5,7'],
    ['verses', { book: 'LUK', chapter: 2, verses: '5-1' }, 'verses must be above 0 and go up'],
    ['verses', { book: 'LUK', chapter: 2, verses: '0-3' }, 'verses must be above 0 and go up'],
    ['book', { book: 'Luke', chapter: 2, verses: '1' }, 'must be a USFM book code'],
    ['chapter', { book: 'LUK', chapter: 0, verses: '1' }, ''],
  ])('rejects a bad %s', (field, ref, expected) => {
    expect(messages(PassageRefSchema.safeParse(ref)).join('\n')).toContain(`${field}: ${expected}`);
  });

  it('accepts deuterocanonical books', () => {
    expect(PassageRefSchema.safeParse({ book: 'SIR', chapter: 1, verses: '1' }).success).toBe(true);
  });
});

describe('CourseSchema', () => {
  it('accepts a valid course', () => {
    expect(CourseSchema.safeParse(fakeCourse()).success).toBe(true);
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['a long code', { code: 'abcd' }, 'code: must be 2–3 lowercase letters'],
    ['a missing translation', { title: { en: 'Only English' } }, 'title.hy'],
    ['levels with a gap', { levels: [{ level: 1, title: { hy: 'Ա', en: 'A', ru: 'А' } }, { level: 3, title: { hy: 'Գ', en: 'C', ru: 'В' } }] }, 'levels: must be numbered 1, 2, 3… without gaps'],
  ])('rejects %s', (_name, overrides, expected) => {
    expect(messages(CourseSchema.safeParse(fakeCourse(overrides))).join('\n')).toContain(expected);
  });
});
