import * as fc from 'fast-check';

import { hasCyrillic, scriptRuns } from './scriptRuns';

describe('script runs (D28, D99)', () => {
  it('D99: finds Cyrillic letters, including ё', () => {
    expect(hasCyrillic('Русский')).toBe(true);
    expect(hasCyrillic('ёлка')).toBe(true);
    expect(hasCyrillic('Հայերեն English 12:30')).toBe(false);
  });

  it('D99: cuts text where the alphabet changes; signs and spaces stay with the word before', () => {
    expect(scriptRuns('Bible Steps — Шаги, 5 уроков.')).toEqual([
      { text: 'Bible Steps — ', script: 'other' },
      { text: 'Шаги, 5 уроков.', script: 'cyrillic' },
    ]);
    expect(scriptRuns('«Русский» և Հայերեն')).toEqual([
      { text: '«Русский» ', script: 'cyrillic' },
      { text: 'և Հայերեն', script: 'other' },
    ]);
    expect(scriptRuns('42 ')).toEqual([{ text: '42 ', script: 'other' }]);
    expect(scriptRuns('')).toEqual([]);
  });

  it('D99: the runs always join back into the same text, and neighbours differ', () => {
    fc.assert(
      fc.property(
        fc
          .array(fc.constantFrom('а', 'Ё', 'b', 'Ա', ' ', '.', '7', '«', '»', '—'))
          .map((a) => a.join('')),
        (text) => {
          const runs = scriptRuns(text);
          expect(runs.map((r) => r.text).join('')).toBe(text);
          runs.slice(1).forEach((r, i) => expect(r.script).not.toBe(runs[i]!.script));
        },
      ),
    );
  });
});
