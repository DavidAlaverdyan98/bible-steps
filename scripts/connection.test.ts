import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readEnvFileKeys } from './connection';

describe('readEnvFileKeys', () => {
  it('returns only requested keys and restores every key touched in process.env', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bible-steps-conn-'));
    const envFile = join(dir, 'test.env');
    const prevExisting = process.env.BIBLE_STEPS_TEST_EXISTING;
    process.env.BIBLE_STEPS_TEST_EXISTING = 'before';
    delete process.env.BIBLE_STEPS_TEST_DEV_KEY;
    delete process.env.BIBLE_STEPS_TEST_PROD_KEY;
    try {
      writeFileSync(
        envFile,
        [
          'BIBLE_STEPS_TEST_DEV_KEY=dev-secret',
          'BIBLE_STEPS_TEST_PROD_KEY=prod-secret',
          'BIBLE_STEPS_TEST_EXISTING=overwritten',
        ].join('\n'),
        'utf8',
      );
      const read = readEnvFileKeys(envFile, ['BIBLE_STEPS_TEST_DEV_KEY']);
      expect(read).toEqual({ BIBLE_STEPS_TEST_DEV_KEY: 'dev-secret' });
      expect(process.env.BIBLE_STEPS_TEST_DEV_KEY).toBeUndefined();
      expect(process.env.BIBLE_STEPS_TEST_PROD_KEY).toBeUndefined();
      expect(process.env.BIBLE_STEPS_TEST_EXISTING).toBe('before');
    } finally {
      if (prevExisting === undefined) delete process.env.BIBLE_STEPS_TEST_EXISTING;
      else process.env.BIBLE_STEPS_TEST_EXISTING = prevExisting;
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
