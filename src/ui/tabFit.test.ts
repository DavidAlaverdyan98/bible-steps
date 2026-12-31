import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import en from '@/i18n/locales/en.json';
import hy from '@/i18n/locales/hy.json';
import ru from '@/i18n/locales/ru.json';

import { fitTabs } from './tabFit';
import { roadSizes, sizes, spacing, typography } from './tokens';

/**
 * Real one-line widths from the app's bold font file (Noto Sans Armenian 800, which also holds the
 * Latin letters): each letter's advance width from the font's cmap and hmtx tables.
 */
function fontWidths(file: string) {
  const font = readFileSync(join(process.cwd(), file));
  const tables: Record<string, number> = {};
  for (let i = 0; i < font.readUInt16BE(4); i += 1) {
    const at = 12 + 16 * i;
    tables[font.toString('latin1', at, at + 4)] = font.readUInt32BE(at + 8);
  }
  const table = (name: string) => {
    const at = tables[name];
    if (at === undefined) throw new Error(`no ${name} table`);
    return at;
  };
  const unitsPerEm = font.readUInt16BE(table('head') + 18);
  const metrics = font.readUInt16BE(table('hhea') + 34);
  const cmap = table('cmap');
  let sub = -1;
  for (let i = 0; i < font.readUInt16BE(cmap + 2); i += 1) {
    const at = cmap + 4 + 8 * i;
    if (font.readUInt16BE(at) === 3 && font.readUInt16BE(at + 2) === 1) {
      sub = cmap + font.readUInt32BE(at + 4);
    }
  }
  const segX2 = font.readUInt16BE(sub + 6);
  const ends = sub + 14;
  const starts = ends + segX2 + 2;
  const deltas = starts + segX2;
  const offsets = deltas + segX2;
  const glyph = (code: number) => {
    for (let i = 0; i < segX2; i += 2) {
      if (code > font.readUInt16BE(ends + i)) continue;
      const start = font.readUInt16BE(starts + i);
      if (code < start) return 0;
      const delta = font.readInt16BE(deltas + i);
      const offset = font.readUInt16BE(offsets + i);
      if (offset === 0) return (code + delta) & 0xffff;
      const g = font.readUInt16BE(offsets + i + offset + 2 * (code - start));
      return g === 0 ? 0 : (g + delta) & 0xffff;
    }
    return 0;
  };
  return (text: string, fontSize: number) => {
    let units = 0;
    for (const char of text) {
      const g = glyph(char.codePointAt(0) ?? 0);
      if (g === 0) throw new Error(`the font has no "${char}"`);
      units += font.readUInt16BE(table('hmtx') + 4 * Math.min(g, metrics - 1));
    }
    return (units * fontSize) / unitsPerEm;
  };
}

const armenianFont = fontWidths(
  'node_modules/@expo-google-fonts/noto-sans-armenian/800ExtraBold/NotoSansArmenian_800ExtraBold.ttf',
);
// D99: Cyrillic letters are drawn in Noto Sans (assets/fonts/noto-sans), picked by src/ui/Text.
const cyrillicFont = fontWidths('assets/fonts/noto-sans/NotoSansCyr_800.ttf');
const width = (text: string, fontSize: number) =>
  (/[\u0400-\u04FF]/.test(text) ? cyrillicFont : armenianFont)(text, fontSize);
const tabs = (t: typeof en.tabs) => [t.home, t.courses, t.friends, t.me];
const labelSets = {
  hy: tabs(hy.tabs),
  en: tabs(en.tabs),
  ru: tabs(ru.tabs),
  // A made-up long label, as a future language might have.
  long: ['Lernen', 'Kursübersichten', 'Freundeskreise', 'Ich'],
};
const cases = (['hy', 'en', 'ru', 'long'] as const).flatMap((set) =>
  [320, 360, 412, 600].flatMap((bar) => [1, 1.3, 2].map((text) => [set, bar, text] as const)),
);

function fitFor(labels: readonly string[], bar: number, textScale: number) {
  // The phone draws the label at its text size, capped at 130% (maxFontSizeMultiplier).
  const fontSize =
    typography.caption.fontSize * Math.min(textScale, roadSizes.tabLabelMaxFontScale);
  const labelWidths = labels.map((label) => width(label, fontSize));
  const minContent = Math.max(roadSizes.tabPillWidth, sizes.touchTarget);
  const fit = fitTabs({
    available: bar,
    labelWidths,
    minContent,
    padding: spacing.xs,
    slack: roadSizes.tabLabelSlack,
  });
  return { fit, labelWidths, minContent };
}

it.each(cases)(
  'D94: %s labels on a %i dp bar at %f× text: one line, same size, tabs follow their labels',
  (set, bar, textScale) => {
    const labels = labelSets[set];
    const { fit, labelWidths, minContent } = fitFor(labels, bar, textScale);
    // Every label, drawn at the shared scale, fits its tab's room on one line.
    labelWidths.forEach((w, i) => {
      expect(w * fit.scale + roadSizes.tabLabelSlack).toBeLessThanOrEqual(fit.inner[i]! + 1e-9);
    });
    // The tabs fill the bar exactly; each holds the pill and is a full touch target.
    expect(fit.widths.reduce((a, b) => a + b, 0)).toBeCloseTo(bar, 6);
    for (const [i, w] of fit.widths.entries()) {
      expect(w).toBeGreaterThanOrEqual(sizes.touchTarget);
      expect(fit.inner[i]).toBeGreaterThanOrEqual(roadSizes.tabPillWidth);
    }
    // Widths follow the labels: the longest label's tab is the widest. (Tabs are equal only when
    // every label is narrower than the pill, as in English.)
    const longest = labelWidths.indexOf(Math.max(...labelWidths));
    expect(fit.widths[longest]).toBe(Math.max(...fit.widths));
    // The free space is shared equally: each tab's extra room over its need is the same.
    const extra = fit.inner.map(
      (r, i) => r - Math.max(minContent, labelWidths[i]! * fit.scale + roadSizes.tabLabelSlack),
    );
    for (const e of extra) expect(e).toBeCloseTo(extra[0]!, 6);
    // Shrunk only when needed, and then just enough (all labels together, one scale).
    if (fit.scale < 1) expect(extra[0]).toBeLessThan(1);
    else expect(fit.scale).toBe(1);
  },
);

it('D94: hy and en keep full size on common phones at 100% text; text over 130% changes nothing', () => {
  for (const labels of [labelSets.hy, labelSets.en]) {
    for (const bar of [360, 412, 600]) expect(fitFor(labels, bar, 1).fit.scale).toBe(1);
    expect(fitFor(labels, 360, 2).fit).toEqual(fitFor(labels, 360, 1.3).fit);
  }
  // In Armenian the tabs are not four equal widths: "Դասընթացներ" gets the most room.
  const hyFit = fitFor(labelSets.hy, 360, 1).fit;
  expect(hyFit.widths[1]).toBeGreaterThan(hyFit.widths[0]! + 10);
  // "Դասընթացներ" is wider than a quarter of a 360 dp bar: the cause of the wrapped label.
  expect(width(hy.tabs.courses, typography.caption.fontSize)).toBeGreaterThan(
    360 / 4 - 2 * spacing.xs,
  );
});

it('D94, D99: Russian tab labels keep full size on one line from 320 dp at 100% text', () => {
  for (const bar of [320, 360, 412, 600]) expect(fitFor(labelSets.ru, bar, 1).fit.scale).toBe(1);
  expect(fitFor(labelSets.ru, 360, 2).fit).toEqual(fitFor(labelSets.ru, 360, 1.3).fit);
  // At the 130% cap on the narrowest phone they still fit, shrinking at most a little.
  expect(fitFor(labelSets.ru, 320, 2).fit.scale).toBeGreaterThan(0.9);
});

it('D94: labels shrink together when they do not fit, and tabs never go below the pill', () => {
  const tight = fitFor(labelSets.long, 320, 2).fit;
  expect(tight.scale).toBeLessThan(1);
  expect(tight.scale).toBeGreaterThan(0.5);
  // No labels at all (an empty bar width) still gives pill-sized tabs and a valid scale.
  const empty = fitTabs({ available: 0, labelWidths: [], minContent: 56, padding: 4, slack: 2 });
  expect(empty).toEqual({ scale: 1, widths: [], inner: [] });
});
