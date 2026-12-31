import { z } from '../_shared/deps.ts';
import { ResultPayloadSchema, type ResultPayload } from './schema.ts';

/* D101: the results of one sync, read one by one. A result the server can't read is neither
   judged nor stored: its ID goes back as `unreadable` and the phone keeps it. Later lessons of
   the same course are `deferred` (not judged yet): judged now they would look locked and be
   rejected. The same lesson done again is not deferred. */

export type ReadResults = {
  results: ResultPayload[];
  unreadable: string[];
  deferred: string[];
  /** Field paths of the unreadable results, never their values (for the error log). */
  fields: string[];
};

const IdOnly = z.object({ clientResultId: z.uuid() });
/** What can still be read of an unreadable result, to know what waits behind it. */
const Lenient = z.object({
  kind: z.enum(['lesson', 'practice']).catch('lesson'),
  courseId: z.string().nullable().catch(null),
  lessonId: z.string().nullable().catch(null),
  finishedAt: z.string().catch(''),
});
type Unreadable = z.infer<typeof Lenient>;

function waitsBehind(p: ResultPayload, u: Unreadable): boolean {
  if (p.kind !== 'lesson' || u.kind === 'practice') return false;
  if (u.courseId !== null && u.courseId !== p.courseId) return false;
  if (u.lessonId !== null && u.lessonId === p.lessonId) return false;
  const after = Date.parse(p.finishedAt);
  const before = Date.parse(u.finishedAt);
  // A time that can't be read: wait, to be safe.
  return Number.isNaN(after) || Number.isNaN(before) || after > before;
}

/** Null when a result's own ID can't be read: the phone couldn't match the answer to it. */
export function readResults(raw: readonly unknown[]): ReadResults | null {
  const readable: ResultPayload[] = [];
  const bad: Unreadable[] = [];
  const unreadable: string[] = [];
  const fields = new Set<string>();
  for (const item of raw) {
    const id = IdOnly.safeParse(item);
    if (!id.success) return null;
    const parsed = ResultPayloadSchema.safeParse(item);
    if (parsed.success) {
      readable.push(parsed.data);
      continue;
    }
    unreadable.push(id.data.clientResultId);
    bad.push(Lenient.parse(typeof item === 'object' && item !== null ? item : {}));
    for (const issue of parsed.error.issues)
      fields.add(issue.path.map(String).join('.') || '(result)');
  }
  const deferred = readable.filter((p) => bad.some((u) => waitsBehind(p, u)));
  return {
    results: readable.filter((p) => !deferred.includes(p)),
    unreadable,
    deferred: deferred.map((p) => p.clientResultId),
    fields: [...fields],
  };
}
