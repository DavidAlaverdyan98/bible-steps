import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { HeroesApi, PackLink } from '@/api/heroesApi';
import type { Lesson } from '@/content/schema';
import { memoryKeyValue } from '@/data/keyValue';
import { err, ok } from '@/lib/result';

import { createHeroesPacks } from './heroesPacks';

// Real paid lessons of hero 2, read from the content folder: no lesson text is written here.
const lesson = (n: string) =>
  JSON.parse(readFileSync(join(__dirname, `../../../content/courses/bible-people/en/level-2/pp-2-${n}.json`), 'utf8')) as Lesson;
const text = JSON.stringify({ format: 1, course: 'bible-people', lang: 'en', level: 2, lessons: [lesson('02'), lesson('03')] });
const sha = createHash('sha256').update(text, 'utf8').digest('hex');
const link: PackLink = {
  path: '/storage/v1/object/sign/heroes-premium/private/bible-people/en/level-2-0123456789abcdef.json?token=t',
  sha256: sha,
  version: Math.max(lesson('02').version, lesson('03').version),
  lessons: 2,
  expiresAt: '2030-01-01T00:05:00.000Z',
};

function setup() {
  const kv = memoryKeyValue();
  let open = true;
  let keep = true;
  let clock = Date.parse('2030-01-01T00:00:00.000Z');
  const shown: Lesson[][] = [];
  const fetched: string[] = [];
  const texts = new Map<string, string>();
  let answer: Awaited<ReturnType<HeroesApi['pack']>> = ok(link);
  const api = { pack: jest.fn(() => Promise.resolve(answer)) } as unknown as HeroesApi;
  const packs = createHeroesPacks({
    kv,
    api,
    proof: () => Promise.resolve(undefined),
    serverUrl: 'http://192.168.1.5:54321/',
    fetchText: (url) => {
      fetched.push(url);
      return Promise.resolve(ok(texts.get(url) ?? text));
    },
    sha256: (t) => Promise.resolve(createHash('sha256').update(t, 'utf8').digest('hex')),
    now: () => new Date(clock).toISOString(),
    unlocked: () => open,
    keep: () => keep,
    apply: (lessons) => shown.push([...lessons]),
    onLocked: () => {
      open = false;
      keep = false;
      return Promise.resolve();
    },
  });
  return {
    kv,
    packs,
    shown,
    fetched,
    api,
    lock: () => {
      open = false;
      keep = false;
    },
    rollClockBack: () => (open = false),
    later: (ms: number) => (clock += ms),
    answer: (a: typeof answer) => (answer = a),
    texts,
    setApi: (fn: (level: number) => Awaited<ReturnType<HeroesApi['pack']>>) =>
      jest.mocked(api.pack).mockImplementation((level: number) => Promise.resolve(fn(level))),
  };
}

it('D108: a hero pack downloads through its short-lived link and shows while open', async () => {
  const t = setup();
  expect(await t.packs.ensure(2, 'en')).toBe('ready');
  expect(t.fetched).toEqual([`http://192.168.1.5:54321${link.path}`]);
  expect(t.shown.at(-1)?.map((l) => l.id)).toEqual(['pp-2-02', 'pp-2-03']);
});

it('D108: a pack confirmed in the last hour is not asked for again; an unchanged one is not downloaded', async () => {
  const t = setup();
  await t.packs.ensure(2, 'en');
  await t.packs.ensure(2, 'en');
  expect(t.api.pack).toHaveBeenCalledTimes(1);
  t.later(61 * 60_000);
  await t.packs.ensure(2, 'en');
  expect(t.api.pack).toHaveBeenCalledTimes(2);
  expect(t.fetched).toHaveLength(1);
});

it('D108: offline, an installed pack keeps working within the offline permission', async () => {
  const t = setup();
  await t.packs.ensure(2, 'en');
  t.later(61 * 60_000);
  t.answer(err('offline'));
  expect(await t.packs.ensure(2, 'en')).toBe('ready');
});

it('D108: losing access hides and deletes every paid pack', async () => {
  const t = setup();
  await t.packs.ensure(2, 'en');
  t.lock();
  await t.packs.refresh();
  expect(t.shown.at(-1)).toEqual([]);
  expect(t.kv.snapshot()).toEqual({});
  expect(await t.packs.ensure(2, 'en')).toBe('locked');
});

it('D108: the server saying "no access" (a refund seen online) deletes the packs', async () => {
  const t = setup();
  await t.packs.ensure(2, 'en');
  t.later(61 * 60_000);
  t.answer(err('locked'));
  expect(await t.packs.ensure(2, 'en')).toBe('locked');
  expect(t.kv.snapshot()).toEqual({});
});

it('D108: a turned-back clock hides paid lessons but keeps the downloads for the next check', async () => {
  const t = setup();
  await t.packs.ensure(2, 'en');
  t.rollClockBack();
  await t.packs.refresh();
  expect(t.shown.at(-1)).toEqual([]);
  expect(Object.keys(t.kv.snapshot()).length).toBeGreaterThan(0);
});

it('D108: two heroes downloading at once both reach the index, so losing access deletes both', async () => {
  const t = setup();
  const hero3 = ['02', '03'].map((n) =>
    JSON.parse(readFileSync(join(__dirname, `../../../content/courses/bible-people/en/level-3/pp-3-${n}.json`), 'utf8')) as Lesson,
  );
  const three = JSON.stringify({ format: 1, course: 'bible-people', lang: 'en', level: 3, lessons: hero3 });
  const sha3 = createHash('sha256').update(three, 'utf8').digest('hex');
  const path3 = link.path.replace('level-2-', 'level-3-');
  t.texts.set(`http://192.168.1.5:54321${path3}`, three);
  const version3 = Math.max(...hero3.map((l) => l.version));
  t.setApi((level) => ok(level === 3 ? { ...link, path: path3, sha256: sha3, version: version3 } : link));
  expect(await Promise.all([t.packs.ensure(2, 'en'), t.packs.ensure(3, 'en')])).toEqual(['ready', 'ready']);
  expect(t.shown.at(-1)).toHaveLength(4);
  t.lock();
  await t.packs.refresh();
  expect(t.kv.snapshot()).toEqual({});
});

it('D108: once a guest\'s purchase is claimed by an account, the guest\'s packs go', async () => {
  const t = setup();
  await t.packs.ensure(2, 'en');
  t.later(61 * 60_000);
  t.answer(err('claimed'));
  expect(await t.packs.ensure(2, 'en')).toBe('locked');
  expect(t.kv.snapshot()).toEqual({});
});
