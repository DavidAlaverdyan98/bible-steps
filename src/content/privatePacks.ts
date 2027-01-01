import { z } from 'zod';

import type { KeyValue } from '@/data/keyValue';
import { log } from '@/lib/log';
import { err, ok, type Result } from '@/lib/result';

import { PrivatePackSchema } from './packFormat';
import { CONTENT_LANGUAGES, type Lesson } from './schema';

/* D108, H6: paid Bible Heroes packs on this phone. Kept in the app's own SQLite key-value store
   (app-private storage; no extra encryption, no expo-secure-store), one key per hero and language,
   plus an index. A pack is used only after its hash, schema, hero, language and version check out;
   the index points at it only after it is saved, so a failed download keeps the old one. Every
   pack is deleted when access ends, on sign-out and on an account switch. */

export const PRIVATE_INDEX_KEY = 'heroesPacks:installed';

const EntrySchema = z.object({
  lang: z.enum(CONTENT_LANGUAGES),
  level: z.int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  version: z.int().positive(),
  /** When the server last confirmed this pack is current (for the one-hour reuse). */
  checkedAt: z.string(),
});
export type PrivateEntry = z.infer<typeof EntrySchema>;
const IndexSchema = z.object({ packs: z.array(EntrySchema) });

/** Every change to the index waits for the one before, so two downloads never drop each other's
    entry (an entry lost from the index would leave its pack on the phone for good). */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

const packKey = (e: Pick<PrivateEntry, 'lang' | 'level' | 'sha256'>) =>
  `heroesPack:${e.lang}/${e.level}@${e.sha256}`;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export async function readIndex(kv: KeyValue): Promise<PrivateEntry[]> {
  try {
    const text = await kv.getItem(PRIVATE_INDEX_KEY);
    const parsed = IndexSchema.safeParse(text === null ? undefined : parseJson(text));
    return parsed.success ? parsed.data.packs : [];
  } catch {
    return [];
  }
}

/** A pack's text, checked against what the server said it is. */
export function readPrivatePack(
  text: string,
  expected: { lang: string; level: number; version: number },
): Lesson[] | null {
  const parsed = PrivatePackSchema.safeParse(parseJson(text));
  if (!parsed.success) return null;
  const p = parsed.data;
  if (p.lang !== expected.lang || p.level !== expected.level) return null;
  if (Math.max(...p.lessons.map((l) => l.version)) !== expected.version) return null;
  return p.lessons;
}

/** The installed paid lessons (only call while access is open). A missing or damaged pack leaves
    the index, so the next visit to its hero downloads it again. */
export function loadPrivateLessons(kv: KeyValue): Promise<Lesson[]> {
  return serial(async () => {
    const out: Lesson[] = [];
    const index = await readIndex(kv);
    const good: PrivateEntry[] = [];
    for (const entry of index) {
      const lessons = await readStored(kv, entry);
      if (lessons) {
        out.push(...lessons);
        good.push(entry);
      } else {
        log.warn(`Heroes pack ${entry.lang}/${entry.level} is missing or damaged; it downloads again`);
        await kv.removeItem(packKey(entry)).catch(() => undefined);
      }
    }
    if (good.length !== index.length)
      await kv.setItem(PRIVATE_INDEX_KEY, JSON.stringify({ packs: good })).catch(() => undefined);
    return out;
  });
}

async function readStored(kv: KeyValue, entry: PrivateEntry): Promise<Lesson[] | null> {
  try {
    const text = await kv.getItem(packKey(entry));
    return text === null ? null : readPrivatePack(text, entry);
  } catch {
    return null;
  }
}

/** The installed entry for one hero and language, only if its pack is stored and intact. */
export function installedPack(kv: KeyValue, lang: string, level: number): Promise<PrivateEntry | null> {
  return serial(async () => {
    const entry = (await readIndex(kv)).find((e) => e.lang === lang && e.level === level);
    return entry && (await readStored(kv, entry)) ? entry : null;
  });
}

export type InstallError = 'download' | 'hash' | 'invalid' | 'save';

/** Checks and saves one downloaded pack, then points the index at it and removes the old one. */
export async function installPrivatePack(
  kv: KeyValue,
  text: string,
  meta: { lang: (typeof CONTENT_LANGUAGES)[number]; level: number; sha256: string; version: number },
  sha256: (text: string) => Promise<string>,
  now: string,
): Promise<Result<true, InstallError>> {
  if ((await sha256(text)).toLowerCase() !== meta.sha256) return err('hash');
  if (!readPrivatePack(text, meta)) return err('invalid');
  return serial(() => save(kv, text, meta, now));
}

async function save(
  kv: KeyValue,
  text: string,
  meta: { lang: (typeof CONTENT_LANGUAGES)[number]; level: number; sha256: string; version: number },
  now: string,
): Promise<Result<true, InstallError>> {
  const index = await readIndex(kv);
  const old = index.find((e) => e.lang === meta.lang && e.level === meta.level);
  const entry: PrivateEntry = { ...meta, checkedAt: now };
  try {
    await kv.setItem(packKey(entry), text);
    const next = [...index.filter((e) => e !== old), entry];
    await kv.setItem(PRIVATE_INDEX_KEY, JSON.stringify({ packs: next }));
  } catch {
    if (old?.sha256 !== meta.sha256) await kv.removeItem(packKey(entry)).catch(() => undefined);
    return err('save');
  }
  if (old && old.sha256 !== meta.sha256) await kv.removeItem(packKey(old)).catch(() => undefined);
  return ok(true);
}

/** The server said the installed pack is still current: remember when. */
export function markChecked(kv: KeyValue, lang: string, level: number, now: string) {
  return serial(async () => {
    const index = await readIndex(kv);
    const next = index.map((e) => (e.lang === lang && e.level === level ? { ...e, checkedAt: now } : e));
    await kv.setItem(PRIVATE_INDEX_KEY, JSON.stringify({ packs: next })).catch(() => undefined);
  });
}

/** D108: access ended, sign-out or another account: every paid pack goes. */
export function removeAllPrivatePacks(kv: KeyValue): Promise<void> {
  return serial(async () => {
    for (const entry of await readIndex(kv)) await kv.removeItem(packKey(entry)).catch(() => undefined);
    await kv.removeItem(PRIVATE_INDEX_KEY).catch(() => undefined);
  });
}
