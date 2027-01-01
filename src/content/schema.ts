import { z } from 'zod';

import { LANGUAGES, type Lang } from '@/domain/languages.ts';

/* The lesson format (docs/content-format.md) as Zod schemas. Objects are strict: a misspelt key is
   an error. Rules about one file live here; rules across files live in rules.ts. */

/** D99: lessons exist in every app language. */
export const CONTENT_LANGUAGES = LANGUAGES;
export type ContentLanguage = Lang;

/** USFM book codes, including deuterocanonical books. Used only to build the reader link (R14). */
export const BOOKS = [
  // Old Testament
  'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH',
  'EZR', 'NEH', 'EST', 'JOB', 'PSA', 'PRO', 'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS',
  'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL',
  // New Testament
  'MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH',
  '1TI', '2TI', 'TIT', 'PHM', 'HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD', 'REV',
  // Deuterocanonical
  'TOB', 'JDT', 'ESG', 'WIS', 'SIR', 'BAR', 'LJE', 'S3Y', 'SUS', 'BEL', '1MA', '2MA', '3MA', '4MA',
  '1ES', '2ES', 'MAN', 'PS2',
] as const;

const text = z.string().min(1, 'must not be empty');
/** A text in every app language (D99). */
export const localized = z.strictObject(
  Object.fromEntries(LANGUAGES.map((lang) => [lang, text])) as { [L in Lang]: typeof text },
);
const positiveInt = z.int().positive();

function unique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

export const COURSE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const LESSON_ID = /^[a-z]{2,3}-\d+-\d{2,}$/;
export const VERSES = /^\d+(-\d+)?(,\d+(-\d+)?)*$/;

export const CourseSchema = z.strictObject({
  id: z.string().regex(COURSE_ID, 'must be lowercase words joined by hyphens'),
  code: z.string().regex(/^[a-z]{2,3}$/, 'must be 2–3 lowercase letters'),
  title: localized,
  description: localized,
  order: positiveInt,
  levels: z
    .array(
      z.strictObject({
        level: positiveInt,
        title: localized,
        /** S16, D67: one sentence on what the level is about, shown when the level before ends. */
        about: localized.optional(),
      }),
    )
    .min(1, 'needs at least one level')
    .refine((levels) => levels.every((l, i) => l.level === i + 1), {
      message: 'must be numbered 1, 2, 3… without gaps',
    }),
});

const exerciseBase = {
  id: z.string().regex(/^[a-z]{2,3}-\d+-\d{2,}-e[1-9]\d*$/, 'must look like <lessonId>-e<n>, n from 1'),
  explain: text,
};

const options = z
  .array(text)
  .min(2, 'needs 2–4 options')
  .max(4, 'needs 2–4 options')
  .refine(unique, 'options must all be different');

function answerInRange(ex: { options: string[]; answer: number }, ctx: z.RefinementCtx) {
  if (ex.answer >= ex.options.length) {
    ctx.addIssue({ code: 'custom', path: ['answer'], message: 'must point to one of the options' });
  }
}

export const MultipleChoiceSchema = z
  .strictObject({
    ...exerciseBase,
    type: z.literal('multiple_choice'),
    prompt: text,
    options,
    answer: z.int().nonnegative(),
  })
  .superRefine(answerInRange);

export const TrueFalseSchema = z.strictObject({
  ...exerciseBase,
  type: z.literal('true_false'),
  statement: text,
  answer: z.boolean(),
});

export const MatchPairsSchema = z.strictObject({
  ...exerciseBase,
  type: z.literal('match_pairs'),
  prompt: text,
  pairs: z
    .array(z.strictObject({ left: text, right: text }))
    .min(3, 'needs 3–5 pairs')
    .max(5, 'needs 3–5 pairs')
    .refine((pairs) => unique(pairs.map((p) => p.left)), 'left items must all be different')
    .refine((pairs) => unique(pairs.map((p) => p.right)), 'right items must all be different'),
});

export const OrderEventsSchema = z.strictObject({
  ...exerciseBase,
  type: z.literal('order_events'),
  prompt: text,
  items: z
    .array(text)
    .min(3, 'needs 3–6 items')
    .max(6, 'needs 3–6 items')
    .refine(unique, 'items must all be different'),
});

export const FillGapSchema = z
  .strictObject({
    ...exerciseBase,
    type: z.literal('fill_gap'),
    text: text.refine((s) => s.split('___').length === 2, 'must contain exactly one ___'),
    options,
    answer: z.int().nonnegative(),
  })
  .superRefine(answerInRange);

export const ExerciseSchema = z.discriminatedUnion('type', [
  MultipleChoiceSchema,
  TrueFalseSchema,
  MatchPairsSchema,
  OrderEventsSchema,
  FillGapSchema,
]);

export const PassageRefSchema = z.strictObject({
  book: z.enum(BOOKS, { error: 'must be a USFM book code such as LUK' }),
  chapter: positiveInt,
  verses: z
    .string()
    .regex(VERSES, 'must look like 5, 1-5 or 1-5,7')
    .refine((v) => {
      const numbers = v.split(/[,-]/).map(Number);
      return numbers.every((n, i) => n > 0 && (i === 0 || n > (numbers[i - 1] ?? 0)));
    }, 'verses must be above 0 and go up'),
});

export const LessonSchema = z
  .strictObject({
    id: z.string().regex(LESSON_ID, 'must look like <code>-<level>-<nn>, e.g. sb-1-01'),
    course: z.string().regex(COURSE_ID, 'must be a course id'),
    lang: z.enum(CONTENT_LANGUAGES),
    level: positiveInt,
    position: positiveInt,
    version: positiveInt,
    status: z.enum(['draft', 'in_review', 'approved']),
    title: text,
    passageLabel: text,
    passageRef: PassageRefSchema,
    estMinutes: z.int().min(3, 'must be 3–5').max(5, 'must be 3–5'),
    summary: text,
    exercises: z.array(ExerciseSchema).min(5, 'needs 5–8 exercises').max(8, 'needs 5–8 exercises'),
    reflection: text.optional(),
    meta: z.strictObject({
      author: text,
      reviewedBy: z.array(text),
      approvedAt: z.iso.date('must be a date like 2027-03-01').optional(),
      notes: z.string().optional(),
    }),
  })
  .superRefine((lesson, ctx) => {
    if (lesson.status === 'approved') {
      if (lesson.meta.reviewedBy.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['meta', 'reviewedBy'], message: 'an approved lesson needs at least one reviewer' });
      }
      if (!lesson.meta.approvedAt) {
        ctx.addIssue({ code: 'custom', path: ['meta', 'approvedAt'], message: 'an approved lesson needs approvedAt' });
      }
    }
    const ids = lesson.exercises.map((e) => e.id);
    if (!unique(ids)) {
      ctx.addIssue({ code: 'custom', path: ['exercises'], message: 'exercise ids must all be different' });
    }
    lesson.exercises.forEach((e, i) => {
      if (!e.id.startsWith(`${lesson.id}-e`)) {
        ctx.addIssue({ code: 'custom', path: ['exercises', i, 'id'], message: `must start with ${lesson.id}-e` });
      }
    });
  });

export type Course = z.infer<typeof CourseSchema>;
export type Lesson = z.infer<typeof LessonSchema>;
export type Exercise = z.infer<typeof ExerciseSchema>;
export type ExerciseType = Exercise['type'];
export type PassageRef = z.infer<typeof PassageRefSchema>;
export type LessonStatus = Lesson['status'];
