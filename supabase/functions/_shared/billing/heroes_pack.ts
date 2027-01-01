import { createClient, z } from '../deps.ts';
import type { PackLink, PackLinker } from './heroes_handlers.ts';

/* D108, H6: short-lived downloads from the private bucket `heroes-premium`. The private manifest
   (written by packs:upload after every pack file) names each hero's pack per language with its
   hash; a signed link works for one file for five minutes. The phone checks the hash, schema and
   version before it replaces a pack (src/content/privatePacks.ts). */

export const PRIVATE_BUCKET = 'heroes-premium';
export const PRIVATE_MANIFEST = 'private/manifest.json';
export const LINK_SECONDS = 300;
const MANIFEST_CACHE_MS = 60_000;

const Entry = z.object({
  course: z.literal('bible-people'),
  lang: z.enum(['hy', 'en', 'ru']),
  level: z.int().positive(),
  version: z.int().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  path: z.string().regex(/^private\/bible-people\/[a-z]+\/level-\d+-[0-9a-f]{16}\.json$/),
  lessons: z.int().positive(),
});
const Manifest = z.object({ format: z.literal(1), packs: z.array(Entry.passthrough()) });
export type PrivateManifest = z.infer<typeof Manifest>;

/** What the linker needs from Storage: tests use a fake. */
export type PrivateStorage = {
  manifest(): Promise<unknown>;
  /** A signed path (from "/storage/v1/...") for one object, or null. */
  sign(path: string, seconds: number): Promise<string | null>;
};

export function packLinker(storage: PrivateStorage, now: () => Date): PackLinker {
  let cached: { at: number; manifest: PrivateManifest } | null = null;
  async function manifest(): Promise<PrivateManifest | null> {
    const t = now().getTime();
    if (cached && t - cached.at < MANIFEST_CACHE_MS) return cached.manifest;
    const parsed = Manifest.safeParse(await storage.manifest());
    if (!parsed.success) return null;
    cached = { at: t, manifest: parsed.data };
    return parsed.data;
  }
  return async (level, lang): Promise<PackLink | null> => {
    const entry = (await manifest())?.packs.find((p) => p.level === level && p.lang === lang);
    if (!entry) return null;
    const path = await storage.sign(entry.path, LINK_SECONDS);
    if (!path) return null;
    return {
      path,
      sha256: entry.sha256,
      version: entry.version,
      lessons: entry.lessons,
      expiresAt: new Date(now().getTime() + LINK_SECONDS * 1000).toISOString(),
    };
  };
}

/** The real private bucket, through the server-only secret key. Never logs paths or links. */
export function supabasePrivateStorage(url: string, secretKey: string): PrivateStorage {
  const client = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const bucket = client.storage.from(PRIVATE_BUCKET);
  return {
    async manifest() {
      const { data, error } = await bucket.download(PRIVATE_MANIFEST);
      if (error || !data) return null;
      try {
        return JSON.parse(await data.text()) as unknown;
      } catch {
        return null;
      }
    },
    async sign(path, seconds) {
      const { data, error } = await bucket.createSignedUrl(path, seconds);
      if (error || !data?.signedUrl) return null;
      // Relative to the project: the phone adds its own address (the local stack's internal
      // address differs from the one the phone uses).
      const at = data.signedUrl.indexOf('/storage/v1/');
      return at >= 0 ? data.signedUrl.slice(at) : null;
    },
  };
}
