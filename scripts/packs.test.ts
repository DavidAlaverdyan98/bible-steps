import {
  ManifestSchema,
  PackSchema,
  PrivateManifestSchema,
  PrivatePackSchema,
} from '../src/content/packFormat';
import { fakeCourse, fakeLesson } from '../src/content/fixtures';
import { CourseSchema, LessonSchema, type Lesson } from '../src/content/schema';
import { buildPacks, sha256Hex } from './packs';

const approved = { author: 'Test', reviewedBy: ['Reviewer'], approvedAt: '2027-03-01' };
function lesson(
  id: string,
  level: number,
  position: number,
  more: Record<string, unknown> = {},
): Lesson {
  return LessonSchema.parse(fakeLesson({ id, level, position, ...more }));
}

const course = CourseSchema.parse(
  fakeCourse({
    levels: [1, 2, 3].map((level) => ({
      level,
      title: { hy: `Մակարդակ ${level}`, en: `Level ${level}`, ru: `Уровень ${level}` },
      ...(level === 2
        ? {
            about: {
              hy: 'Մի նախադասություն։',
              en: 'What level two is about.',
              ru: 'О чём второй уровень.',
            },
          }
        : {}),
    })),
  }),
);
const build = (ls: readonly Lesson[], target: 'dev' | 'prod') => buildPacks(ls, [course], target);

const lessons = [
  lesson('fc-1-01', 1, 1),
  lesson('fc-2-02', 2, 2, { status: 'approved', meta: approved, version: 3 }),
  lesson('fc-2-01', 2, 1),
  lesson('fc-2-01', 2, 1, { lang: 'hy' }),
  lesson('fc-3-01', 3, 1),
];

describe('buildPacks', () => {
  const heroes = { ...course, id: 'bible-people', code: 'pp' };
  const stories = [1, 2].flatMap((level) =>
    [1, 2, 3].map((position) =>
      lesson(`pp-${level}-0${position}`, level, position, {
        course: heroes.id,
        ...(position < 3 && { status: 'approved', meta: approved }),
      }),
    ),
  );
  it.each(['local', 'dev', 'prod'] as const)(
    'D108: %s separates both stories, including level 1',
    (target) => {
      const { files, manifest, premium } = buildPacks(stories, [heroes], target);
      expect(files).toHaveLength(1);
      const free = PackSchema.parse(JSON.parse(files[0]?.text ?? ''));
      expect(free.lessons.map((l) => l.id)).toEqual(['pp-2-01']);
      expect(ManifestSchema.parse(JSON.parse(manifest.text)).packs[0]?.lessons).toBe(1);
      expect(premium.files).toHaveLength(2);
      const index = PrivateManifestSchema.parse(JSON.parse(premium.manifest.text));
      expect(index.packs.map((p) => p.level)).toEqual([1, 2]);
      premium.files.forEach((f, i) => {
        const paid = PrivatePackSchema.parse(JSON.parse(f.text));
        expect(paid.lessons.map((l) => l.position)).toEqual(target === 'prod' ? [2] : [2, 3]);
        expect(index.packs[i]?.sha256).toBe(sha256Hex(f.text));
        expect(manifest.text).not.toContain(f.path);
        expect(PackSchema.safeParse(paid).success).toBe(false);
      });
      expect(PrivatePackSchema.safeParse(free).success).toBe(false);
    },
  );

  it('D108: reject mixed legacy packs and paid content with a misleading wrapper', () => {
    const mixed = { format: 1, course: heroes.id, lang: 'en', level: 2, lessons: stories.slice(3) };
    expect(PackSchema.safeParse(mixed).success).toBe(false);
    expect(PrivatePackSchema.safeParse(mixed).success).toBe(false);
    expect(PackSchema.safeParse({ ...mixed, course: 'simple-bible' }).success).toBe(false);
  });
  it('R22: one pack per course, language and level 2+, lessons in order; level 1 stays in the app', () => {
    const { files, manifest } = build(lessons, 'dev');
    const parsed = ManifestSchema.parse(JSON.parse(manifest.text));
    expect(parsed.packs.map((p) => [p.course, p.lang, p.level, p.lessons, p.version])).toEqual([
      ['fake-course', 'en', 2, 2, 3],
      ['fake-course', 'en', 3, 1, 1],
      ['fake-course', 'hy', 2, 1, 1],
    ]);
    const en2 = PackSchema.parse(JSON.parse(files[0]?.text ?? ''));
    expect(en2.lessons.map((l) => l.id)).toEqual(['fc-2-01', 'fc-2-02']);
    expect(manifest.path).toBe('packs/manifest.json');
    // The level's title travels with the pack: course.json ships inside the app.
    expect(parsed.packs[0]?.title).toEqual({ hy: 'Մակարդակ 2', en: 'Level 2', ru: 'Уровень 2' });
    // D67: and its "about" sentence, when course.json has one.
    expect(parsed.packs[0]?.about?.en).toBe('What level two is about.');
    expect(parsed.packs[1]?.about).toBeUndefined();
  });

  it('R24: the manifest lists each file with the sha256 of its exact text', () => {
    const { files, manifest } = build(lessons, 'dev');
    const parsed = ManifestSchema.parse(JSON.parse(manifest.text));
    files.forEach((f, i) => {
      const entry = parsed.packs[i];
      expect(entry?.path).toBe(f.path);
      expect(entry?.sha256).toBe(sha256Hex(f.text));
      expect(entry?.bytes).toBe(Buffer.byteLength(f.text, 'utf8'));
      // The name carries the hash, so a changed pack is a new file.
      expect(f.path).toContain(entry?.sha256.slice(0, 16));
    });
  });

  it('R23, D27: production packs hold approved lessons only', () => {
    const { files, manifest } = build(lessons, 'prod');
    const parsed = ManifestSchema.parse(JSON.parse(manifest.text));
    expect(parsed.packs.map((p) => [p.lang, p.level, p.lessons])).toEqual([['en', 2, 1]]);
    expect(PackSchema.parse(JSON.parse(files[0]?.text ?? '')).lessons.map((l) => l.id)).toEqual([
      'fc-2-02',
    ]);
  });

  it('the same lessons give the same files (no change, nothing to download)', () => {
    expect(build(lessons, 'dev')).toEqual(build([...lessons].reverse(), 'dev'));
  });

  it('a level missing from course.json stops the build', () => {
    expect(() => buildPacks(lessons, [], 'dev')).toThrow(
      'Level 2 is not in fake-course/course.json',
    );
  });

  it('only level 1: no packs', () => {
    expect(JSON.parse(build([lessons[0] as Lesson], 'dev').manifest.text)).toEqual({
      format: 1,
      packs: [],
    });
  });
});
