import { approvedMeta, fakeExercises, fakeLesson } from '../src/content/fixtures';
import { LessonSchema, type Lesson } from '../src/content/schema';
import { catalogChanges, catalogRows, chunk, readAllPages, type CatalogRow } from './catalog';

function lesson(overrides: Record<string, unknown> = {}): Lesson {
  return LessonSchema.parse(fakeLesson(overrides));
}

const row = (overrides: Partial<CatalogRow> = {}): CatalogRow => ({
  lesson_id: 'fc-1-01',
  course_id: 'fake-course',
  level: 1,
  position: 1,
  est_minutes: 4,
  exercise_count: 5,
  exercise_ids: ['fc-1-01-e1', 'fc-1-01-e2', 'fc-1-01-e3', 'fc-1-01-e4', 'fc-1-01-e5'],
  version: 1,
  status: 'draft',
  ...overrides,
});

describe('catalogRows', () => {
  it('D7: one row per lesson with the minutes and exercise count from its file', () => {
    const r = catalogRows([lesson(), lesson({ lang: 'hy' })], 'local');
    expect(r).toEqual({ ok: true, rows: [row()] });
  });

  it('D7: a language with a different number of exercises is an error', () => {
    const r = catalogRows(
      [
        lesson(),
        lesson({
          lang: 'hy',
          exercises: [
            ...fakeExercises('fc-1-01'),
            { ...fakeExercises('fc-1-01')[0], id: 'fc-1-01-e6' },
          ],
        }),
      ],
      'local',
    );
    expect(r).toEqual({ ok: false, errors: ['fc-1-01: en and hy differ in number of exercises'] });
  });

  it('D7: the languages must agree on minutes, number of exercises and place', () => {
    const r = catalogRows(
      [
        lesson(),
        lesson({ lang: 'hy', estMinutes: 5 }),
        lesson({ id: 'fc-1-02', position: 2 }),
        lesson({ id: 'fc-1-02', position: 3, lang: 'hy' }),
      ],
      'local',
    );
    expect(r).toEqual({
      ok: false,
      errors: ['fc-1-01: en and hy differ in estMinutes', 'fc-1-02: en and hy differ in place'],
    });
  });

  it('D39: the status is the least advanced language; the version the highest', () => {
    const r = catalogRows(
      [
        lesson({ status: 'approved', meta: approvedMeta, version: 3 }),
        lesson({ lang: 'hy', status: 'in_review', version: 2 }),
      ],
      'dev',
    );
    expect(r).toEqual({ ok: true, rows: [row({ status: 'in_review', version: 3 })] });
  });

  it('D27, D39: prod publishes only lessons approved in every language', () => {
    const lessons = [
      lesson({ status: 'approved', meta: approvedMeta }),
      lesson({ lang: 'hy', status: 'approved', meta: approvedMeta }),
      lesson({ id: 'fc-1-02', position: 2, status: 'approved', meta: approvedMeta }),
      lesson({ id: 'fc-1-02', position: 2, lang: 'hy' }),
      lesson({ id: 'fc-1-03', position: 3 }),
    ];
    const prod = catalogRows(lessons, 'prod');
    expect(prod.ok && prod.rows.map((x) => x.lesson_id)).toEqual(['fc-1-01']);
  });

  it('D46: local and dev publish drafts too, so development and preview builds are known', () => {
    const r = catalogRows([lesson(), lesson({ id: 'fc-1-02', position: 2 })], 'local');
    expect(r.ok && r.rows.map((x) => [x.lesson_id, x.status])).toEqual([
      ['fc-1-01', 'draft'],
      ['fc-1-02', 'draft'],
    ]);
  });
});

describe('catalog exercise IDs', () => {
  it('D17: each row lists its exercise IDs; the languages must have the same ones', () => {
    const other = fakeExercises('fc-1-01').map((e, i) =>
      i === 0 ? { ...e, id: 'fc-1-01-e9' } : e,
    );
    expect(catalogRows([lesson(), lesson({ lang: 'hy', exercises: other })], 'local')).toEqual({
      ok: false,
      errors: ['fc-1-01: en and hy differ in exercise IDs'],
    });
  });

  it('D17: a row published without exercise IDs is changed to list them', () => {
    const { exercise_ids: _ids, ...old } = row();
    const changes = catalogChanges(
      [row()],
      [old, { ...row({ lesson_id: 'fc-1-02' }), exercise_ids: null }],
    );
    expect(changes.changed).toEqual([{ row: row(), fields: ['exercise_ids 0 → 5'] }]);
  });
});

describe('catalogChanges', () => {
  it('lists new, changed and unchanged rows', () => {
    const changes = catalogChanges(
      [
        row(),
        row({ lesson_id: 'fc-1-02', position: 2 }),
        row({ lesson_id: 'fc-1-03', position: 3 }),
      ],
      [row(), row({ lesson_id: 'fc-1-02', position: 2, est_minutes: 3, status: 'in_review' })],
    );
    expect(changes).toEqual({
      added: [row({ lesson_id: 'fc-1-03', position: 3 })],
      changed: [
        {
          row: row({ lesson_id: 'fc-1-02', position: 2 }),
          fields: ['est_minutes 3 → 4', 'status in_review → draft'],
        },
      ],
      unchanged: 1,
      serverOnly: [],
    });
  });

  it('D46: rows only on the server are reported and kept, never deleted', () => {
    const changes = catalogChanges([row()], [row(), row({ lesson_id: 'fc-1-09', position: 9 })]);
    expect(changes.serverOnly).toEqual(['fc-1-09']);
  });
});

describe('catalog pagination and batching (>1,000 rows)', () => {
  it('reads every page past PostgREST 1,000-row limit', async () => {
    const all = Array.from({ length: 1354 }, (_, i) => i);
    const ranges: [number, number][] = [];
    const read = await readAllPages(async (from, to) => {
      ranges.push([from, to]);
      return all.slice(from, to + 1);
    }, 1000);
    expect(read).toHaveLength(1354);
    expect(ranges).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
  });

  it('splits large upserts into batches', () => {
    const batches = chunk(
      Array.from({ length: 1354 }, (_, i) => i),
      500,
    );
    expect(batches.map((b) => b.length)).toEqual([500, 500, 354]);
  });
});
