import { env } from '@/config/env';
import { getLesson, type ContentError, type LessonEntry } from '@/content/loader';
import { err, ok, type Result } from '@/lib/result';
import { useOpenInSomePerson } from '@/state/people';
import { useContentLanguage, useLessonStates } from '@/state/selectors';

export type LessonEntryError = ContentError | { kind: 'locked-lesson'; lessonId: string };

/** D95: `testMode` plays a locked lesson that saves nothing (development builds only). */
export type PlayableEntry = LessonEntry & { testMode: boolean };

/**
 * The lesson to play, in the app language, as this build's channel shows it (R23, D32). A locked
 * lesson is refused even when its route is opened directly, for example from a link (R4), unless
 * a person's list opens it (People of the Bible, D96), or
 * `allowLocked` ("Show all levels" on, D95): then it plays in test mode. A finished one can be
 * repeated (D9).
 */
export function useLessonEntry(
  lessonId: string | undefined,
  allowLocked = false,
): Result<PlayableEntry, LessonEntryError> {
  const lang = useContentLanguage();
  const entry = getLesson(lessonId ?? '', lang, env.contentChannel);
  const states = useLessonStates(entry.ok ? entry.value.lesson.course : null);
  const byPerson = useOpenInSomePerson(entry.ok ? entry.value.lesson.id : '');
  if (!entry.ok) return entry;
  const locked =
    !byPerson &&
    states.find((s) => s.entry.lesson.id === entry.value.lesson.id)?.state === 'locked';
  if (locked && !allowLocked) {
    return err({ kind: 'locked-lesson', lessonId: entry.value.lesson.id });
  }
  return ok({ ...entry.value, testMode: locked });
}
