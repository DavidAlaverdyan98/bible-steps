import hy from './locales/hy.json';

/** Every Armenian string with its key. */
function strings(node: unknown, prefix = ''): [string, string][] {
  if (typeof node === 'string') return [[prefix, node]];
  if (typeof node !== 'object' || node === null) return [];
  return Object.entries(node).flatMap(([k, v]) => strings(v, prefix ? `${prefix}.${k}` : k));
}

/**
 * Placeholders that may take a hyphenated ending ("5-ից", "19:00-ին", "$3-ով", "Google Play-ում"):
 * numbers, times, prices, usernames (Latin letters only) and store names (Latin). Anything else,
 * such as a month or a course name in Armenian, joins its ending without a hyphen, so the string
 * must hold the whole word instead (e.g. `me.sinceMonth`).
 */
const HYPHEN_OK = ['time', 'price', 'username', 'store'];

describe('Armenian endings (D68)', () => {
  it('D68: an ending is hyphenated only after numbers, times, prices and Latin names', () => {
    const wrong = strings(hy).flatMap(([key, text]) =>
      [...text.matchAll(/{{\s*(\w+)\s*(,\s*number\s*)?}}-/g)]
        .filter((m) => m[2] === undefined && !HYPHEN_OK.includes(m[1] ?? ''))
        .map((m) => `${key}: {{${m[1] ?? ''}}}-`),
    );
    expect(wrong).toEqual([]);
  });

  it('D68: no Armenian word is hyphenated to an ending (Latin words, such as "Bible Steps-ից", may be)', () => {
    const wrong = strings(hy).flatMap(([key, text]) =>
      [...text.matchAll(/([\u0531-\u0587]+)-([\u0531-\u0587]+)/g)]
        // "Ինչ-որ" (something) is one word written with a hyphen.
        .filter((m) => m[0] !== 'Ինչ-որ')
        .map((m) => `${key}: ${m[0]}`),
    );
    expect(wrong).toEqual([]);
  });
});
