import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { flameHeight, flamePaths } from './flame';

/** The flame paths of one of David's drawings in docs/hero/. */
function drawn(file: string): string[] {
  const svg = readFileSync(join(__dirname, '../../../docs/hero', file), 'utf8');
  const group = /<g id="flame">([\s\S]*?)<\/g>/.exec(svg)?.[1] ?? '';
  return [...group.matchAll(/ d="([^"]+)"/g)].map((m) => m[1] ?? '');
}

describe('the flame is the streak (D36, HERO-SPEC)', () => {
  it('D36: an ember at 0 days, about 37 at 3, full (92) from 100 days', () => {
    expect(flameHeight(0)).toBe(14);
    expect(flameHeight(3)).toBeCloseTo(37.4, 1);
    expect(flameHeight(100)).toBeCloseTo(92, 5);
    expect(flameHeight(1000)).toBe(92);
    expect(flameHeight(-1)).toBe(14);
  });

  it('D36: grows with every day and never shrinks as the streak grows', () => {
    for (let d = 0; d < 120; d++) expect(flameHeight(d + 1)).toBeGreaterThanOrEqual(flameHeight(d));
  });

  it.each([
    [14, 'hero-streak-0-ember.svg'],
    [36, 'hero-streak-3.svg'],
    [62, 'hero-streak-30.svg'],
    [92, 'hero-streak-100.svg'],
  ])('D36: a flame %d high is exactly the one in %s', (h, file) => {
    expect(flamePaths(h)).toEqual(drawn(file));
  });

  it('D36: sizes between the drawings are blended; outside them, clamped', () => {
    const [outer] = flamePaths(49);
    expect(outer).toMatch(/^M100\.0 41\.0 /);
    expect(flamePaths(5)).toEqual(flamePaths(14));
    expect(flamePaths(200)).toEqual(flamePaths(92));
  });
});
