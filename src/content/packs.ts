import { z } from 'zod';

import type { KeyValue } from '@/data/keyValue';
import { PEOPLE_COURSE_ID } from '@/domain/config.ts';
import { log } from '@/lib/log';
import { err, ok, type Result } from '@/lib/result';

import {
  MANIFEST_PATH,
  ManifestEntrySchema,
  ManifestSchema,
  packId,
  PackSchema,
  type ManifestEntry,
  type Pack,
} from './packFormat';
import type { Lesson } from './schema';

/* Downloaded lesson packs (R22, R24, D65). Each pack's text is kept under its own key in the
   phone's key-value store (SQLite); the list of installed packs and the last manifest are kept
   apart. A pack is used only after its hash and its contents check out, and the list points at it
   only after it is saved, so a failed download always leaves the old pack in use. */

export const INSTALLED_KEY = 'packs:installed';
export const KNOWN_KEY = 'packs:manifest';
const packKey = (e: ManifestEntry) => `pack:${packId(e)}@${e.sha256}`;
// D108: a public Heroes pack can only carry the introduction. Ignore pre-split manifests.
const publicEntry = (e: ManifestEntry) => e.course !== PEOPLE_COURSE_ID || e.lessons === 1;

export type FetchError = 'offline' | 'http';

export type PackDeps = {
  kv: KeyValue;
  /** The public bucket's address, ending in "/". */
  baseUrl: string;
  fetchText: (url: string) => Promise<Result<string, FetchError>>;
  /** sha256 of the text's UTF-8 bytes, in lowercase hex. */
  sha256: (text: string) => Promise<string>;
};

export type UpdateError = 'offline' | 'no-manifest' | 'bad-manifest';
/** How many packs are installed now, and which ones failed (they keep their old version). */
export type UpdateOutcome = { installed: number; failed: string[] };

const InstalledSchema = z.object({ packs: z.array(ManifestEntrySchema) });

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

async function readJson<T>(kv: KeyValue, key: string, schema: z.ZodType<T>): Promise<T | null> {
  try {
    const text = await kv.getItem(key);
    if (text === null) return null;
    const parsed = schema.safeParse(parseJson(text));
    if (!parsed.success) log.warn(`Saved "${key}" failed the check; ignored (D43)`);
    return parsed.success ? parsed.data : null;
  } catch {
    log.warn(`Saved "${key}" could not be read; ignored (D43)`);
    return null;
  }
}

/** A pack's text, checked: valid, and the course, language and level the manifest names. */
function readPack(text: string, entry: ManifestEntry): Pack | null {
  const parsed = PackSchema.safeParse(parseJson(text));
  if (!parsed.success) return null;
  const p = parsed.data;
  return packId(p) === packId(entry) ? p : null;
}

/** The installed packs' lessons and the last manifest seen, from the phone alone (offline). */
export async function loadInstalled(
  kv: KeyValue,
): Promise<{ lessons: Lesson[]; known: ManifestEntry[] }> {
  const installed = (await readJson(kv, INSTALLED_KEY, InstalledSchema))?.packs ?? [];
  const known = (await readJson(kv, KNOWN_KEY, ManifestSchema))?.packs.filter(publicEntry) ?? [];
  const lessons: Lesson[] = [];
  for (const entry of installed) {
    try {
      if (!publicEntry(entry)) {
        await kv.removeItem(packKey(entry));
        continue;
      }
      const text = await kv.getItem(packKey(entry));
      const pack = text === null ? null : readPack(text, entry);
      if (pack) lessons.push(...pack.lessons);
      else log.warn(`Pack ${packId(entry)} is missing or damaged; it downloads again when online`);
    } catch {
      log.warn(`Pack ${packId(entry)} could not be read`);
    }
  }
  return { lessons, known };
}

/** The saved text of an installed pack still checks out. */
async function stillGood(kv: KeyValue, entry: ManifestEntry): Promise<boolean> {
  try {
    const text = await kv.getItem(packKey(entry));
    return text !== null && readPack(text, entry) !== null;
  } catch {
    return false;
  }
}

/**
 * R24: reads the manifest and downloads every pack that is new, changed, or damaged on the phone.
 * Packs the manifest no longer lists are removed (R23: e.g. a lesson no longer approved). Each one is checked
 * (hash, then contents) and saved before the list points at it; the old one is removed after.
 */
export async function updatePacks(deps: PackDeps): Promise<Result<UpdateOutcome, UpdateError>> {
  const { kv } = deps;
  const reply = await deps.fetchText(`${deps.baseUrl}${MANIFEST_PATH}`);
  if (!reply.ok) return err(reply.error === 'offline' ? 'offline' : 'no-manifest');
  const manifest = ManifestSchema.safeParse(parseJson(reply.value));
  if (!manifest.success) return err('bad-manifest');
  manifest.data.packs = manifest.data.packs.filter(publicEntry);
  try {
    await kv.setItem(KNOWN_KEY, JSON.stringify(manifest.data));
  } catch {
    log.warn('The pack manifest could not be saved');
  }

  let installed = (await readJson(kv, INSTALLED_KEY, InstalledSchema))?.packs ?? [];
  const failed: string[] = [];
  for (const entry of manifest.data.packs) {
    const id = packId(entry);
    const current = installed.find((e) => packId(e) === id);
    if (current?.sha256 === entry.sha256 && (await stillGood(kv, current))) continue;
    const text = await deps.fetchText(`${deps.baseUrl}${entry.path}`);
    if (
      !text.ok ||
      (await deps.sha256(text.value)).toLowerCase() !== entry.sha256.toLowerCase() ||
      !readPack(text.value, entry)
    ) {
      failed.push(id);
      continue;
    }
    const next = [...installed.filter((e) => packId(e) !== id), entry];
    try {
      await kv.setItem(packKey(entry), text.value);
      await kv.setItem(INSTALLED_KEY, JSON.stringify({ packs: next }));
    } catch {
      failed.push(id);
      // The list still points at the old pack; drop the new text if it was saved.
      if (current?.sha256 !== entry.sha256) await kv.removeItem(packKey(entry)).catch(() => undefined);
      continue;
    }
    installed = next;
    if (current && current.sha256 !== entry.sha256) {
      await kv.removeItem(packKey(current)).catch(() => undefined);
    }
  }

  const listed = new Set(manifest.data.packs.map(packId));
  const gone = installed.filter((e) => !listed.has(packId(e)));
  if (gone.length > 0) {
    const kept = installed.filter((e) => listed.has(packId(e)));
    try {
      await kv.setItem(INSTALLED_KEY, JSON.stringify({ packs: kept }));
      installed = kept;
      for (const e of gone) await kv.removeItem(packKey(e)).catch(() => undefined);
    } catch {
      log.warn('Packs no longer listed could not be removed');
    }
  }
  if (failed.length > 0) log.warn(`Packs not updated (the old ones stay): ${failed.join(', ')}`);
  return ok({ installed: installed.length, failed });
}
