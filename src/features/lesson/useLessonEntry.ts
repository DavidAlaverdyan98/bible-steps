import { env } from '@/config/env';
import { getLesson, type ContentError, type LessonEntry } from '@/content/loader';
import { err, type Result } from '@/lib/result';
import { useContentLanguage, useLessonStates } from '@/state/selectors';

export type LessonEntryError = ContentError | { kind: 'locked-lesson'; lessonId: string };

/**
 * The lesson to play, in the app language, as this build's channel shows it (R23, D32). A locked
 * lesson is refused even when its route is opened directly, for example from a link (R4); a
 * finished one can be repeated (D9).
 */
export function useLessonEntry(
  lessonId: string | undefined,
): Result<LessonEntry, LessonEntryError> {
  const lang = useContentLanguage();
  const entry = getLesson(lessonId ?? '', lang, env.contentChannel);
  const states = useLessonStates(entry.ok ? entry.value.lesson.course : null);
  if (!entry.ok) return entry;
  const state = states.find((s) => s.entry.lesson.id === entry.value.lesson.id)?.state;
  return state === 'locked'
    ? err({ kind: 'locked-lesson', lessonId: entry.value.lesson.id })
    : entry;
}
