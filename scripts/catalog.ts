import type { Lesson, LessonStatus } from '../src/content/schema';

/* The server's lesson catalog, built from the lesson files (D7, D27, D39, D46). Pure: the
   publishing script does the reading, the network and the questions. */

export type CatalogTarget = 'local' | 'dev' | 'prod';

/** One `lessons_catalog` row, with the database's column names. */
export type CatalogRow = {
  lesson_id: string;
  course_id: string;
  level: number;
  position: number;
  est_minutes: number;
  exercise_count: number;
  /** D17: the lesson's exercise IDs, sorted; sync deletes review items of removed ones. */
  exercise_ids: string[];
  version: number;
  status: LessonStatus;
};

const STATUS_ORDER: readonly LessonStatus[] = ['draft', 'in_review', 'approved'];
const FIELDS = [
  'course_id',
  'level',
  'position',
  'est_minutes',
  'exercise_count',
  'version',
  'status',
] as const satisfies readonly (keyof CatalogRow)[];

/**
 * One row per lesson ID, merging its language versions. The languages must agree on course,
 * place, minutes, number of exercises and exercise IDs (the server counts one number for
 * everyone, D7). The status is the least advanced of the languages; the version, the highest.
 * `prod` keeps only lessons approved in every language they exist in (D27, D39); `local` and
 * `dev` keep all, so development and preview builds never send a lesson the server doesn't know
 * (D46).
 */
export function catalogRows(
  lessons: readonly Lesson[],
  target: CatalogTarget,
): { ok: true; rows: CatalogRow[] } | { ok: false; errors: string[] } {
  const byId = new Map<string, Lesson[]>();
  for (const l of lessons) byId.set(l.id, [...(byId.get(l.id) ?? []), l]);

  const rows: CatalogRow[] = [];
  const errors: string[] = [];
  for (const [id, versions] of [...byId].sort(([a], [b]) => a.localeCompare(b))) {
    const [first, ...others] = versions;
    if (first === undefined) continue;
    const row: CatalogRow = {
      lesson_id: id,
      course_id: first.course,
      level: first.level,
      position: first.position,
      est_minutes: first.estMinutes,
      exercise_count: first.exercises.length,
      exercise_ids: exerciseIds(first),
      version: Math.max(...versions.map((v) => v.version)),
      status: versions
        .map((v) => v.status)
        .reduce((a, b) => (STATUS_ORDER.indexOf(a) <= STATUS_ORDER.indexOf(b) ? a : b)),
    };
    for (const other of others) {
      const differs: string[] = [];
      if (other.course !== first.course) differs.push('course');
      if (other.level !== first.level || other.position !== first.position) differs.push('place');
      if (other.estMinutes !== first.estMinutes) differs.push('estMinutes');
      if (other.exercises.length !== first.exercises.length) differs.push('number of exercises');
      else if (exerciseIds(other).join() !== row.exercise_ids.join()) differs.push('exercise IDs');
      if (differs.length > 0) {
        errors.push(`${id}: ${first.lang} and ${other.lang} differ in ${differs.join(', ')}`);
      }
    }
    if (target !== 'prod' || row.status === 'approved') rows.push(row);
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, rows };
}

function exerciseIds(lesson: Lesson): string[] {
  return lesson.exercises.map((e) => e.id).sort();
}

export type CatalogChanges = {
  added: CatalogRow[];
  changed: { row: CatalogRow; fields: string[] }[];
  unchanged: number;
  /** On the server but not in the files: kept, never deleted (phones may still send them). */
  serverOnly: string[];
};

/** A row as the server has it: published before Task 3.4, it may lack the exercise IDs. */
export type ServerRow = Omit<CatalogRow, 'exercise_ids'> & { exercise_ids?: string[] | null };

export function catalogChanges(
  rows: readonly CatalogRow[],
  server: readonly ServerRow[],
): CatalogChanges {
  const onServer = new Map(server.map((r) => [r.lesson_id, r]));
  const changes: CatalogChanges = { added: [], changed: [], unchanged: 0, serverOnly: [] };
  for (const row of rows) {
    const old = onServer.get(row.lesson_id);
    if (old === undefined) {
      changes.added.push(row);
      continue;
    }
    const fields = FIELDS.filter((f) => old[f] !== row[f]).map((f) => `${f} ${old[f]} → ${row[f]}`);
    // Rows published before Task 3.4 have no list yet (D17).
    const oldIds = old.exercise_ids ?? [];
    if (oldIds.join() !== row.exercise_ids.join()) {
      fields.push(`exercise_ids ${oldIds.length} → ${row.exercise_ids.length}`);
    }
    if (fields.length > 0) changes.changed.push({ row, fields });
    else changes.unchanged += 1;
  }
  const inFiles = new Set(rows.map((r) => r.lesson_id));
  changes.serverOnly = server
    .map((r) => r.lesson_id)
    .filter((id) => !inFiles.has(id))
    .sort();
  return changes;
}

/** PostgREST caps a single select at 1,000 rows; the catalog now has 1,350+ lessons. */
export const CATALOG_PAGE_SIZE = 1000;
/** Keep each upsert request comfortably sized when publishing hundreds of lessons. */
export const CATALOG_UPSERT_BATCH = 500;

/** Reads every page of a table ordered deterministically until a page is shorter than `pageSize`. */
export async function readAllPages<T>(
  fetchPage: (from: number, to: number) => Promise<T[]>,
  pageSize = CATALOG_PAGE_SIZE,
): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = await fetchPage(from, from + pageSize - 1);
    all.push(...page);
    if (page.length < pageSize) return all;
  }
}

/** Splits `items` into slices of at most `size`. */
export function chunk<T>(items: readonly T[], size = CATALOG_UPSERT_BATCH): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
