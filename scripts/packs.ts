import { createHash } from 'node:crypto';

import {
  MANIFEST_PATH,
  PACK_FORMAT,
  ManifestSchema,
  PackSchema,
  PrivateManifestSchema,
  PrivatePackSchema,
  type Manifest,
  type ManifestEntry,
  type Pack,
} from '../src/content/packFormat';
import type { Course, Lesson } from '../src/content/schema';
import { needsHeroesSubscription } from '../src/domain/heroAccess.ts';
import type { CatalogTarget } from './catalog';

/* Builds the lesson packs (R22, D27): levels 2 and up, one file per course, language and level,
   and the manifest that lists them with their sha256. Pure: the script does the writing. */

export type PackFile = { path: string; text: string };
export type PackSet = { files: PackFile[]; manifest: PackFile };
export type BuiltPacks = PackSet & { premium: PackSet };

export const sha256Hex = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/**
 * `prod` packs hold approved lessons only (R23, D27); `local` and `dev` packs hold drafts too, as
 * development and preview builds show them with a badge.
 */
export function buildPacks(
  lessons: readonly Lesson[],
  courses: readonly Course[],
  target: CatalogTarget,
): BuiltPacks {
  const visible = lessons.filter((l) => target !== 'prod' || l.status === 'approved');
  return {
    ...packSet(
      visible.filter((l) => l.level >= 2 && !needsHeroesSubscription(l)),
      courses,
      false,
    ),
    premium: packSet(visible.filter(needsHeroesSubscription), courses, true),
  };
}

function packSet(lessons: readonly Lesson[], courses: readonly Course[], paid: boolean): PackSet {
  const directory = paid ? 'private' : 'packs';
  const groups = new Map<string, Lesson[]>();
  for (const l of lessons) {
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
    (paid ? PrivatePackSchema : PackSchema).parse(pack);
    const text = JSON.stringify(pack);
    const hash = sha256Hex(text);
    const levelInfo = courses
      .find((c) => c.id === first.course)
      ?.levels.find((l) => l.level === first.level);
    const title = levelInfo?.title;
    // validate:content asks for every level in course.json; never write a manifest phones refuse.
    if (!title) throw new Error(`Level ${first.level} is not in ${first.course}/course.json`);
    const path = `${directory}/${first.course}/${first.lang}/level-${first.level}-${hash.slice(0, 16)}.json`;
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
  (paid ? PrivateManifestSchema : ManifestSchema).parse(manifest);
  return {
    files,
    manifest: {
      path: paid ? 'private/manifest.json' : MANIFEST_PATH,
      text: `${JSON.stringify(manifest, null, 2)}\n`,
    },
  };
}
