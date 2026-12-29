// The release gate (D99): what `npm run check:release` checks before a production build or update.
// Pure: the runner (release-gate.ts) reads the files and runs the checks.

import { LANGUAGES, type Lang } from '../src/domain/languages.ts';

/**
 * Whether the gate runs. By hand (`npm run check:release`) it always does. As the EAS build hook it
 * runs only for builds that show production content: development and preview builds may still lack
 * a language (D32).
 */
export function gateRuns(fromEasHook: boolean, channel: string | undefined): boolean {
  return !fromEasHook || channel === undefined || channel === '' || channel === 'production';
}

type LessonFile = { path: string; data: unknown };

/** Approved lessons per course and language: one line per course, every language named. */
export function approvedSummary(files: readonly LessonFile[]): string[] {
  const counts = new Map<string, Record<Lang, number>>();
  for (const { data } of files) {
    if (typeof data !== 'object' || data === null) continue;
    const { course, lang, status } = data as Record<string, unknown>;
    if (typeof course !== 'string' || typeof lang !== 'string' || status !== 'approved') continue;
    const row =
      counts.get(course) ??
      (Object.fromEntries(LANGUAGES.map((l) => [l, 0])) as Record<Lang, number>);
    if ((LANGUAGES as readonly string[]).includes(lang)) row[lang as Lang] += 1;
    counts.set(course, row);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([course, row]) => `${course}: ${LANGUAGES.map((l) => `${l} ${row[l]}`).join(', ')} approved`,
    );
}
