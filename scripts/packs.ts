import { createHash } from 'node:crypto';

import {
  MANIFEST_PATH,
  PACK_FORMAT,
  type Manifest,
  type ManifestEntry,
  type Pack,
} from '../src/content/packFormat';
import type { Course, Lesson } from '../src/content/schema';
import type { CatalogTarget } from './catalog';

/* Builds the lesson packs (R22, D27): levels 2 and up, one file per course, language and level,
   and the manifest that lists them with their sha256. Pure: the script does the writing. */

export type PackFile = { path: string; text: string };

export const sha256Hex = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/**
 * `prod` packs hold approved lessons only (R23, D27); `local` and `dev` packs hold drafts too, as
 * development and preview builds show them with a badge.
 */
export function buildPacks(
  lessons: readonly Lesson[],
  courses: readonly Course[],
  target: CatalogTarget,
): { files: PackFile[]; manifest: PackFile } {
  const groups = new Map<string, Lesson[]>();
  for (const l of lessons) {
    if (l.level < 2) continue; // level 1 ships inside the app
    if (target === 'prod' && l.status !== 'approved') continue;
    const key = `${l.course}/${l.lang}/${l.level}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const files: PackFile[] = [];
  const entries: ManifestEntry[] = [];
  for (const key of [...groups.keys()].sort()) {
    const group = (groups.get(key) ?? []).sort((a, b) => a.position - b.position);
    const first = group[0];
    if (!first) continue;
    const pack: Pack = {
      format: PACK_FORMAT,
      course: first.course,
      lang: first.lang,
      level: first.level,
      lessons: group,
    };
    const text = JSON.stringify(pack);
    const hash = sha256Hex(text);
    const levelInfo = courses
      .find((c) => c.id === first.course)
      ?.levels.find((l) => l.level === first.level);
    const title = levelInfo?.title;
    // validate:content asks for every level in course.json; never write a manifest phones refuse.
    if (!title) throw new Error(`Level ${first.level} is not in ${first.course}/course.json`);
    const path = `packs/${first.course}/${first.lang}/level-${first.level}-${hash.slice(0, 16)}.json`;
    files.push({ path, text });
    entries.push({
      course: first.course,
      lang: first.lang,
      level: first.level,
      version: Math.max(...group.map((l) => l.version)),
      sha256: hash,
      path,
      lessons: group.length,
      bytes: Buffer.byteLength(text, 'utf8'),
      title,
      ...(levelInfo?.about ? { about: levelInfo.about } : {}),
    });
  }
  const manifest: Manifest = { format: PACK_FORMAT, packs: entries };
  return {
    files,
    manifest: { path: MANIFEST_PATH, text: `${JSON.stringify(manifest, null, 2)}\n` },
  };
}
