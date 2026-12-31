/** A word this short (letters only) never sits alone on the last line of a wrapped title. */
const SHORT = 3;

/**
 * Joins a short last word to the word before it with a no-break space, so a title that wraps (large
 * text) never leaves "է" or "up" alone on its last line. Other text is returned unchanged.
 */
export function noOrphan(text: string): string {
  const match = /^(.*\S) (\S+)$/su.exec(text);
  if (!match) return text;
  const [, head = '', last = ''] = match;
  const letters = last.replace(/[^\p{L}\p{N}]/gu, '');
  return [...letters].length <= SHORT ? `${head}\u00A0${last}` : text;
}
