import { createHash } from 'node:crypto';

import { memoryKeyValue } from '@/data/keyValue';
import { err, ok } from '@/lib/result';

import { fakeLesson } from './fixtures';
import { PACK_FORMAT, type Manifest, type ManifestEntry } from './packFormat';
import { INSTALLED_KEY, KNOWN_KEY, loadInstalled, updatePacks, type PackDeps } from './packs';

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
const BASE = 'https://example.test/storage/v1/object/public/content/';

function pack(level: number, title: string) {
  const lessons = [fakeLesson({ id: `fc-${level}-01`, level, title })];
  return JSON.stringify({ format: PACK_FORMAT, course: 'fake-course', lang: 'en', level, lessons });
}
function entry(text: string, level: number, path = `packs/fake-course/en/level-${level}-${sha(text).slice(0, 16)}.json`): ManifestEntry {
  return {
    course: 'fake-course',
    lang: 'en',
    level,
    version: 1,
    sha256: sha(text),
    path,
    lessons: 1,
    bytes: text.length,
    title: { hy: 'Երկրորդ մակարդակ', en: 'Second level', ru: 'Второй уровень' },
  };
}

/** A fake bucket: files by path; `down` makes every request fail as offline. */
function bucket(files: Record<string, string>) {
  const state = { files: { ...files }, down: false, requests: [] as string[] };
  const deps = (kv = memoryKeyValue()): PackDeps & { kv: ReturnType<typeof memoryKeyValue> } => ({
    kv,
    baseUrl: BASE,
    sha256: (text) => Promise.resolve(sha(text)),
    fetchText: (url) => {
      state.requests.push(url);
      if (state.down) return Promise.resolve(err('offline' as const));
      const text = state.files[url.slice(BASE.length)];
      return Promise.resolve(text === undefined ? err('http' as const) : ok(text));
    },
  });
  return { state, deps };
}
const manifest = (...packs: ManifestEntry[]) =>
  JSON.stringify({ format: PACK_FORMAT, packs } satisfies Manifest);

const titles = async (kv: ReturnType<typeof memoryKeyValue>) =>
  (await loadInstalled(kv)).lessons.map((l) => `${l.id}:${l.title}`);

describe('lesson packs', () => {
  const v1 = pack(2, 'Level two, first version');
  const v2 = pack(2, 'Level two, second version');
  const e1 = entry(v1, 2);
  const e2 = entry(v2, 2);

  it('D108: purge legacy mixed Heroes downloads offline and never fetch them again', async () => {
    const old = { ...e1, course: 'bible-people', lessons: 12 };
    const key = `pack:bible-people/en/2@${old.sha256}`;
    const kv = memoryKeyValue({
      [INSTALLED_KEY]: JSON.stringify({ packs: [old] }),
      [KNOWN_KEY]: manifest(old),
      [key]: v1,
    });
    expect(await loadInstalled(kv)).toEqual({ lessons: [], known: [] });
    expect(await kv.getItem(key)).toBeNull();
    const { state, deps } = bucket({ 'packs/manifest.json': manifest(old) });
    await updatePacks(deps(kv));
    expect(state.requests).toEqual([`${BASE}packs/manifest.json`]);
    expect(await loadInstalled(kv)).toEqual({ lessons: [], known: [] });
  });

  it('R22: a pack in the manifest is downloaded, checked and then available offline', async () => {
    const { state, deps } = bucket({ 'packs/manifest.json': manifest(e1), [e1.path]: v1 });
    const d = deps();
    expect(await updatePacks(d)).toEqual({ ok: true, value: { installed: 1, failed: [] } });
    state.down = true;
    expect(await titles(d.kv)).toEqual(['fc-2-01:Level two, first version']);
  });

  it('R24: a newer pack replaces the old one; the same one is not downloaded again', async () => {
    const { state, deps } = bucket({ 'packs/manifest.json': manifest(e1), [e1.path]: v1 });
    const d = deps();
    await updatePacks(d);
    state.requests = [];
    await updatePacks(d);
    expect(state.requests).toEqual([`${BASE}packs/manifest.json`]);

    state.files = { 'packs/manifest.json': manifest(e2), [e2.path]: v2 };
    await updatePacks(d);
    expect(await titles(d.kv)).toEqual(['fc-2-01:Level two, second version']);
    // The old pack's text is gone from the phone.
    expect(Object.keys(d.kv.snapshot()).filter((k) => k.startsWith('pack:'))).toHaveLength(1);
  });

  it('R24: a download with the wrong hash keeps the old pack', async () => {
    const { state, deps } = bucket({ 'packs/manifest.json': manifest(e1), [e1.path]: v1 });
    const d = deps();
    await updatePacks(d);
    // The manifest promises v2, but the file holds something else.
    state.files = { 'packs/manifest.json': manifest(e2), [e2.path]: `${v2} ` };
    expect(await updatePacks(d)).toEqual({ ok: true, value: { installed: 1, failed: ['fake-course/en/2'] } });
    expect(await titles(d.kv)).toEqual(['fc-2-01:Level two, first version']);
  });

  it('R24: uppercase hex from sha256 still matches the manifest hash', async () => {
    const { deps } = bucket({ 'packs/manifest.json': manifest(e1), [e1.path]: v1 });
    const d = { ...deps(), sha256: (text: string) => Promise.resolve(sha(text).toUpperCase()) };
    expect(await updatePacks(d)).toEqual({ ok: true, value: { installed: 1, failed: [] } });
    expect(await titles(d.kv)).toEqual(['fc-2-01:Level two, first version']);
  });

  it('R24: a pack that is missing or not a valid pack keeps the old one', async () => {
    const { state, deps } = bucket({ 'packs/manifest.json': manifest(e1), [e1.path]: v1 });
    const d = deps();
    await updatePacks(d);
    const broken = '{"format":1,"course":"fake-course","lang":"en","level":2,"lessons":[]}';
    const eb = entry(broken, 2);
    state.files = { 'packs/manifest.json': manifest(eb), [eb.path]: broken };
    expect((await updatePacks(d)).ok).toBe(true);
    state.files = { 'packs/manifest.json': manifest(e2) }; // file not there
    expect(await updatePacks(d)).toEqual({ ok: true, value: { installed: 1, failed: ['fake-course/en/2'] } });
    expect(await titles(d.kv)).toEqual(['fc-2-01:Level two, first version']);
  });

  it('R24: a pack that is not the one the manifest names (another level) is refused', async () => {
    const level3 = pack(3, 'Level three');
    const wrong = { ...entry(level3, 2), path: 'packs/fake-course/en/level-2-x.json' };
    const { deps } = bucket({ 'packs/manifest.json': manifest(wrong), [wrong.path]: level3 });
    const d = deps();
    expect(await updatePacks(d)).toEqual({ ok: true, value: { installed: 0, failed: ['fake-course/en/2'] } });
  });

  it('R22: a pack damaged or missing on the phone downloads again', async () => {
    const { deps } = bucket({ 'packs/manifest.json': manifest(e1), [e1.path]: v1 });
    const d = deps();
    await updatePacks(d);
    const key = Object.keys(d.kv.snapshot()).find((k) => k.startsWith('pack:')) ?? '';
    await d.kv.removeItem(key);
    expect(await titles(d.kv)).toEqual([]);
    await updatePacks(d);
    expect(await titles(d.kv)).toEqual(['fc-2-01:Level two, first version']);
  });

  it('R23: a pack the manifest no longer lists is removed', async () => {
    const { state, deps } = bucket({ 'packs/manifest.json': manifest(e1), [e1.path]: v1 });
    const d = deps();
    await updatePacks(d);
    state.files['packs/manifest.json'] = manifest();
    expect(await updatePacks(d)).toEqual({ ok: true, value: { installed: 0, failed: [] } });
    expect(await titles(d.kv)).toEqual([]);
    expect(Object.keys(d.kv.snapshot()).filter((k) => k.startsWith('pack:'))).toEqual([]);
  });

  it('offline or a broken manifest changes nothing', async () => {
    const { state, deps } = bucket({ 'packs/manifest.json': manifest(e1), [e1.path]: v1 });
    const d = deps();
    await updatePacks(d);
    state.down = true;
    expect(await updatePacks(d)).toEqual({ ok: false, error: 'offline' });
    state.down = false;
    state.files['packs/manifest.json'] = '{"format":2}';
    expect(await updatePacks(d)).toEqual({ ok: false, error: 'bad-manifest' });
    expect(await titles(d.kv)).toEqual(['fc-2-01:Level two, first version']);
  });

  it('remembers the manifest, so a level not downloaded yet is known', async () => {
    const { deps } = bucket({ 'packs/manifest.json': manifest(e1) });
    const d = deps();
    await updatePacks(d);
    const loaded = await loadInstalled(d.kv);
    expect(loaded.lessons).toEqual([]);
    expect(loaded.known.map((k) => k.level)).toEqual([2]);
  });

  it('D43: damaged saved data is ignored, not a crash', async () => {
    const kv = memoryKeyValue({ [INSTALLED_KEY]: 'not json', [KNOWN_KEY]: '{"format":9}' });
    expect(await loadInstalled(kv)).toEqual({ lessons: [], known: [] });
  });
});
