import type { HeroesApi, HeroesProof, PackLink } from '@/api/heroesApi';
import type { FetchError } from '@/content/packs';
import {
  installedPack,
  installPrivatePack,
  loadPrivateLessons,
  markChecked,
  removeAllPrivatePacks,
} from '@/content/privatePacks';
import type { ContentLanguage, Lesson } from '@/content/schema';
import type { KeyValue } from '@/data/keyValue';
import { heroesCheckIsFresh } from '@/domain/heroAccess.ts';
import type { Result } from '@/lib/result';

/* D108, H6: downloads one hero's paid pack when it is needed (the hero's page or a lesson), through
   a short-lived link from heroes-pack, and shows paid lessons only while access is open. A pack
   the server confirmed in the last hour is not asked for again. */

export type HeroesPacksDeps = {
  kv: KeyValue;
  api: HeroesApi | null;
  /** A guest's store proof (accounts need none). Read from the store each time, never saved. */
  proof: () => Promise<HeroesProof | undefined>;
  /** The app's Supabase project address (signed paths are relative to it). */
  serverUrl: string | null;
  fetchText: (url: string) => Promise<Result<string, FetchError>>;
  sha256: (text: string) => Promise<string>;
  now: () => string;
  /** Whether paid lessons open now on this phone (offline permission, state/heroes.ts). */
  unlocked: () => boolean;
  /** Whether downloads may stay: false once access ended, on sign-out or another account. A
      turned-back clock hides paid lessons until the server checks again, without deleting. */
  keep: () => boolean;
  /** Makes the paid lessons visible (or none). */
  apply: (lessons: readonly Lesson[]) => void;
  /** The server said there is no access now: ask it for the current access (heroesFlow.refresh). */
  onLocked?: () => Promise<unknown>;
};

export type EnsureOutcome = 'ready' | 'locked' | 'offline' | 'failed';

export function createHeroesPacks(deps: HeroesPacksDeps) {
  const running = new Map<string, Promise<EnsureOutcome>>();

  /** Shows the installed paid lessons while open; hides them otherwise, and deletes every paid
      pack once access is gone. */
  async function refresh(): Promise<void> {
    if (!deps.unlocked()) {
      deps.apply([]);
      if (!deps.keep()) await removeAllPrivatePacks(deps.kv);
      return;
    }
    deps.apply(await loadPrivateLessons(deps.kv));
  }

  async function download(level: number, lang: ContentLanguage): Promise<EnsureOutcome> {
    if (!deps.unlocked()) return 'locked';
    const installed = await installedPack(deps.kv, lang, level);
    if (installed && heroesCheckIsFresh(installed.checkedAt, deps.now())) return 'ready';
    if (!deps.api || !deps.serverUrl) return 'failed';
    const link: Result<PackLink, string> = await deps.api.pack(level, lang, await deps.proof());
    if (!link.ok) {
      // No access, or the purchase now belongs to an account: the packs go.
      if (link.error === 'locked' || link.error === 'claimed' || link.error === 'other_account') {
        await deps.onLocked?.();
        await refresh();
        return 'locked';
      }
      // Offline with an installed pack: keep learning within the offline permission.
      return installed ? 'ready' : link.error === 'offline' ? 'offline' : 'failed';
    }
    if (installed?.sha256 === link.value.sha256) {
      await markChecked(deps.kv, lang, level, deps.now());
      return 'ready';
    }
    const text = await deps.fetchText(`${deps.serverUrl.replace(/\/+$/, '')}${link.value.path}`);
    if (!text.ok) return installed ? 'ready' : text.error === 'offline' ? 'offline' : 'failed';
    const saved = await installPrivatePack(
      deps.kv,
      text.value,
      { lang, level, sha256: link.value.sha256, version: link.value.version },
      deps.sha256,
      deps.now(),
    );
    // Access may have ended while downloading.
    await refresh();
    return saved.ok ? 'ready' : 'failed';
  }

  return {
    refresh,
    /** One hero's pack in this language, downloaded or updated if needed. */
    ensure(level: number, lang: ContentLanguage): Promise<EnsureOutcome> {
      const key = `${lang}/${level}`;
      const pending = running.get(key);
      if (pending) return pending;
      const work = download(level, lang).finally(() => running.delete(key));
      running.set(key, work);
      return work;
    },
  };
}

export type HeroesPacks = ReturnType<typeof createHeroesPacks>;
