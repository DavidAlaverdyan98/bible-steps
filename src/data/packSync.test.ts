import { memoryKeyValue } from '@/data/keyValue';
import type { PackDeps } from '@/content/packs';
import { err, ok } from '@/lib/result';

import { createPackUpdater, fetchText, packBaseUrl } from './packSync';

describe('pack sync', () => {
  it('D65: the packs live in the public bucket "content" of the app\'s Supabase project', () => {
    expect(packBaseUrl('https://abc.supabase.co/')).toBe(
      'https://abc.supabase.co/storage/v1/object/public/content/',
    );
  });

  it('R24: a failed request counts as offline; a missing file is an HTTP error', async () => {
    const original = global.fetch;
    try {
      global.fetch = jest.fn(() => Promise.reject(new Error('network'))) as typeof fetch;
      expect(await fetchText('https://x.test/a')).toEqual(err('offline'));
      global.fetch = jest.fn(() =>
        Promise.resolve(new Response('nope', { status: 404 })),
      ) as typeof fetch;
      expect(await fetchText('https://x.test/a')).toEqual(err('http'));
      global.fetch = jest.fn(() => Promise.resolve(new Response('hello'))) as typeof fetch;
      expect(await fetchText('https://x.test/a')).toEqual(ok('hello'));
    } finally {
      global.fetch = original;
    }
  });

  it('R22: load shows the installed packs; update checks once at a time, then shows them again', async () => {
    let calls = 0;
    let release: () => void = () => undefined;
    const deps: PackDeps = {
      kv: memoryKeyValue(),
      baseUrl: 'https://x.test/',
      sha256: () => Promise.resolve(''),
      fetchText: () => {
        calls += 1;
        return new Promise((resolve) => {
          release = () => resolve(err('offline'));
        });
      },
    };
    const apply = jest.fn();
    const updater = createPackUpdater(deps, apply);
    await updater.load();
    expect(apply).toHaveBeenCalledWith([], []);
    const first = updater.update();
    const second = updater.update();
    expect(calls).toBe(1);
    release();
    await Promise.all([first, second]);
    expect(apply).toHaveBeenCalledTimes(2);
  });
});
