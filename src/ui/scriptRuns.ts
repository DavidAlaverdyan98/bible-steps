/* D28, D99: Noto Sans Armenian has Armenian and Latin letters but no Cyrillic, so Cyrillic text is
   drawn in Noto Sans (the same design, cut to Latin and Cyrillic). The font follows the letters,
   not the app language: «Русский» looks right in the Armenian app and «Հայերեն» in the Russian one. */

export type Script = 'cyrillic' | 'other';

const CYRILLIC = /[\u0400-\u04FF]/;
const LETTER = /\p{L}/u;

const scriptOf = (ch: string): Script | null =>
  CYRILLIC.test(ch) ? 'cyrillic' : LETTER.test(ch) ? 'other' : null;

export function hasCyrillic(text: string): boolean {
  return CYRILLIC.test(text);
}

/**
 * The text cut into runs by script. Spaces, digits and signs join the run before them (at the
 * start, the run after them), so a font never changes inside a word or before a full stop.
 */
export function scriptRuns(text: string): { text: string; script: Script }[] {
  const runs: { text: string; script: Script }[] = [];
  let pending = '';
  for (const ch of text) {
    const script = scriptOf(ch);
    const last = runs.at(-1);
    if (script === null) {
      if (last) last.text += ch;
      else pending += ch;
    } else if (last && last.script === script) {
      last.text += ch;
    } else {
      runs.push({ text: pending + ch, script });
      pending = '';
    }
  }
  if (pending) runs.push({ text: pending, script: 'other' });
  return runs;
}
