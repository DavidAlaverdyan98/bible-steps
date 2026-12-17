import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('D80: the Data API never exposes the admin schema', () => {
  it('D80: api.schemas in supabase/config.jsonc does not list admin', () => {
    const config = readFileSync(join(__dirname, '..', 'supabase', 'config.jsonc'), 'utf8');
    const lists = [...config.matchAll(/^\s*"schemas"\s*:\s*\[([^\]]*)\]/gm)].map((m) => m[1] ?? '');
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      const schemas = [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
      expect(schemas).toContain('public');
      expect(schemas).not.toContain('admin');
    }
  });
});
