import { z } from 'zod';

import { CONTENT_LANGUAGES, COURSE_ID, LessonSchema } from './schema';

/* Lesson packs (R22, R24; docs/architecture.md, "Content pipeline"): levels 2 and up of a course,
   one file per course, language and level, listed in a manifest with each file's sha256. The
   build script writes them; the app checks them with these schemas before use. */

export const PACK_FORMAT = 1;
/** Where the manifest lives in the public Storage bucket `content`. */
export const MANIFEST_PATH = 'packs/manifest.json';
export const PACK_BUCKET = 'content';

const sha256 = z.string().regex(/^[0-9a-f]{64}$/, 'must be a sha256 in hex');

export const PackSchema = z.strictObject({
  format: z.literal(PACK_FORMAT),
  course: z.string().regex(COURSE_ID),
  lang: z.enum(CONTENT_LANGUAGES),
  level: z.int().min(2),
  lessons: z.array(LessonSchema).min(1),
});
export type Pack = z.infer<typeof PackSchema>;

export const ManifestEntrySchema = z.strictObject({
  course: z.string().regex(COURSE_ID),
  lang: z.enum(CONTENT_LANGUAGES),
  level: z.int().min(2),
  /** The highest lesson version in the pack. */
  version: z.int().positive(),
  /** Of the file's exact UTF-8 text: a different hash means a newer pack. */
  sha256,
  /** In the bucket; the name includes the hash, so a cached old file is never mistaken for it. */
  path: z.string().regex(/^packs\/[a-z0-9/._-]+\.json$/),
  lessons: z.int().positive(),
  bytes: z.int().positive(),
  /** The level's title from course.json, which ships inside the app: a new level needs it here. */
  title: z.strictObject({ hy: z.string().min(1), en: z.string().min(1) }),
  /** The level's "about" sentence from course.json, when it has one (S16, D67). */
  about: z.strictObject({ hy: z.string().min(1), en: z.string().min(1) }).optional(),
});
export type ManifestEntry = z.infer<typeof ManifestEntrySchema>;

export const ManifestSchema = z.strictObject({
  format: z.literal(PACK_FORMAT),
  packs: z.array(ManifestEntrySchema),
});
export type Manifest = z.infer<typeof ManifestSchema>;

/** One pack's identity: course, language and level. */
export const packId = (p: Pick<ManifestEntry, 'course' | 'lang' | 'level'>) =>
  `${p.course}/${p.lang}/${p.level}`;
