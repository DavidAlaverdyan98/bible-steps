import type { Person } from '../src/content/people';

/* The server's copy of People of the Bible (D96), built from content/people.json. Pure: the
   publishing script does the reading, the network and the questions. */

/** One `people_lessons` row, with the database's column names. */
export type PeopleRow = { person_id: string; position: number; lesson_id: string };

/**
 * Each person's lessons in story order, keeping only lessons published to this target (on `prod`,
 * approved ones), numbered again from 1. A person left with no lesson gets no rows (R23).
 */
export function peopleRows(
  people: readonly Pick<Person, 'id' | 'lessons'>[],
  publishedLessonIds: ReadonlySet<string>,
): PeopleRow[] {
  return people.flatMap((p) =>
    p.lessons
      .filter((id) => publishedLessonIds.has(id))
      .map((lesson_id, i) => ({ person_id: p.id, position: i + 1, lesson_id })),
  );
}

export type PeopleChanges = {
  /** New places, or places whose lesson changed. */
  upsert: PeopleRow[];
  /** Places on the server that the file no longer has. */
  remove: Pick<PeopleRow, 'person_id' | 'position'>[];
  unchanged: number;
};

const key = (r: Pick<PeopleRow, 'person_id' | 'position'>) => `${r.person_id}#${r.position}`;

/** What publishing changes. Unlike lessons, people rows are replaced: no phone sends them. */
export function peopleChanges(
  rows: readonly PeopleRow[],
  server: readonly PeopleRow[],
): PeopleChanges {
  const onServer = new Map(server.map((r) => [key(r), r]));
  const inFiles = new Set(rows.map(key));
  const upsert = rows.filter((r) => onServer.get(key(r))?.lesson_id !== r.lesson_id);
  return {
    upsert,
    remove: server
      .filter((r) => !inFiles.has(key(r)))
      .map(({ person_id, position }) => ({ person_id, position })),
    unchanged: rows.length - upsert.length,
  };
}
