import { env } from '@/config/env';
import { getLesson, type ContentError, type LessonEntry } from '@/content/loader';
import type { Result } from '@/lib/result';
import { useContentLanguage } from '@/state/selectors';

/** The lesson to play, in the app language, as this build's channel shows it (R23, D32). */
export function useLessonEntry(lessonId: string | undefined): Result<LessonEntry, ContentError> {
  const lang = useContentLanguage();
  return getLesson(lessonId ?? '', lang, env.contentChannel);
}
