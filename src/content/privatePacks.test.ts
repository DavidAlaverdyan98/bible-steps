import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { memoryKeyValue } from '@/data/keyValue';

import {
  installedPack,
  installPrivatePack,
  PRIVATE_INDEX_KEY,
  loadPrivateLessons,
  readIndex,
  removeAllPrivatePacks,
} from './privatePacks';

// Real paid lessons of hero 2 (Noah), read from the content folder: no text is written here.
const lesson = (n: string) =>
  JSON.parse(
    readFileSync(join(__dirname, `../../content/courses/bible-people/en/level-2/pp-2-${n}.json`), 'utf8'),
  ) as { version: number };
const paid = [lesson('02'), lesson('03')];
const pack = (lessons = paid) =>
  JSON.stringify({ format: 1, course: 'bible-people', lang: 'en', level: 2, lessons });
const sha = (text: string) => Promise.resolve(createHash('sha256').update(text, 'utf8').digest('hex'));
const meta = async (text: string) => ({
  lang: 'en' as const,
  level: 2,
  sha256: await sha(text),
  version: Math.max(...paid.map((l) => l.version)),
});
const NOW = '2030-01-01T00:00:00.000Z';

it('D108: a paid pack is used only after its hash, schema, hero and version check out', async () => {
  const kv = memoryKeyValue();
  const text = pack();
  expect(await installPrivatePack(kv, text, await meta(text), sha, NOW)).toEqual({ ok: true, value: true });
  expect((await loadPrivateLessons(kv)).map((l) => (l as unknown as { id: string }).id)).toEqual(['pp-2-02', 'pp-2-03']);

  const tampered = text.replace('"level":2', '"level":2 ');
  expect(await installPrivatePack(kv, tampered, await meta(text), sha, NOW)).toEqual({ ok: false, error: 'hash' });
  const otherHero = JSON.stringify({ ...JSON.parse(text), level: 3 });
  expect(await installPrivatePack(kv, otherHero, { ...(await meta(text)), sha256: await sha(otherHero) }, sha, NOW)).toEqual({
    ok: false,
    error: 'invalid',
  });
  const wrongVersion = { ...(await meta(text)), version: 99 };
  expect(await installPrivatePack(kv, text, wrongVersion, sha, NOW)).toEqual({ ok: false, error: 'invalid' });
  // A free introduction is never a paid pack.
  const intro = pack([lesson('01')]);
  expect((await installPrivatePack(kv, intro, { ...(await meta(intro)), version: lesson('01').version }, sha, NOW)).ok).toBe(false);
  expect(await readIndex(kv)).toHaveLength(1);
});

it('D108: a newer pack replaces the old one; a failed save keeps the old one', async () => {
  const kv = memoryKeyValue();
  const first = pack([paid[0]!]);
  await installPrivatePack(kv, first, { ...(await meta(first)), version: paid[0]!.version }, sha, NOW);
  const second = pack();
  await installPrivatePack(kv, second, await meta(second), sha, NOW);
  expect(Object.keys(kv.snapshot()).filter((k) => k.startsWith('heroesPack:'))).toHaveLength(1);
  expect(await loadPrivateLessons(kv)).toHaveLength(2);

  // The index can't be written: the old pack stays in use and the new file is removed.
  const failing = { ...kv, setItem: (key: string, value: string) => (key === PRIVATE_INDEX_KEY ? Promise.reject(new Error('disk full')) : kv.setItem(key, value)) };
  const third = pack([paid[1]!]);
  const saved = await installPrivatePack(failing, third, { ...(await meta(third)), version: paid[1]!.version }, sha, NOW);
  expect(saved).toEqual({ ok: false, error: 'save' });
  expect(await loadPrivateLessons(kv)).toHaveLength(2);
  expect(Object.keys(kv.snapshot()).filter((k) => k.startsWith('heroesPack:'))).toHaveLength(1);
});

it('D108: a missing or damaged pack leaves the index, so it downloads again', async () => {
  const kv = memoryKeyValue();
  const text = pack();
  await installPrivatePack(kv, text, await meta(text), sha, NOW);
  const key = Object.keys(kv.snapshot()).find((k) => k.startsWith('heroesPack:'))!;
  await kv.setItem(key, '{broken');
  expect(await installedPack(kv, 'en', 2)).toBeNull();
  expect(await loadPrivateLessons(kv)).toEqual([]);
  expect(await readIndex(kv)).toEqual([]);
});

it('D108: losing access deletes every paid pack from the phone', async () => {
  const kv = memoryKeyValue();
  const text = pack();
  await installPrivatePack(kv, text, await meta(text), sha, NOW);
  await removeAllPrivatePacks(kv);
  expect(kv.snapshot()).toEqual({});
  expect(await loadPrivateLessons(kv)).toEqual([]);
});
