import { loadInstalled, updatePacks, type FetchError, type PackDeps } from '@/content/packs';
import type { ManifestEntry } from '@/content/packFormat';
import type { Lesson } from '@/content/schema';
import { PACK_BUCKET } from '@/content/packFormat';
import { log } from '@/lib/log';
import { err, ok, type Result } from '@/lib/result';

/* When the phone loads and updates its lesson packs (R22, R24, D65): the installed ones at start,
   then a check of the manifest at start and each time the app comes to the front. */

/** The public bucket's address on the app's Supabase project (D65). */
export function packBaseUrl(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${PACK_BUCKET}/`;
}

export const FETCH_TIMEOUT_MS = 30_000;

/** GET as text; any network trouble or a timeout counts as offline. */
export async function fetchText(
  url: string,
  timeoutMs = FETCH_TIMEOUT_MS,
): Promise<Result<string, FetchError>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return err('http');
    return ok(await res.text());
  } catch {
    return err('offline');
  } finally {
    clearTimeout(timer);
  }
}

export type PackUpdater = {
  /** Shows the installed packs (works offline). */
  load: () => Promise<void>;
  /** Checks the manifest and downloads newer packs; one check at a time. */
  update: () => Promise<void>;
};

export function createPackUpdater(
  deps: PackDeps,
  apply: (lessons: readonly Lesson[], known: ManifestEntry[]) => void,
): PackUpdater {
  let running: Promise<void> | null = null;
  const load = async () => {
    const installed = await loadInstalled(deps.kv);
    apply(installed.lessons, installed.known);
  };
  const update = () => {
    running ??= (async () => {
      try {
        const r = await updatePacks(deps);
        if (!r.ok && r.error !== 'offline') log.warn(`Lesson packs not checked: ${r.error}`);
        await load();
      } finally {
        running = null;
      }
    })();
    return running;
  };
  return { load, update };
}
