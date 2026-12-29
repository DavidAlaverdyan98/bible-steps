import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { PERSON_ART } from '../src/features/people/personArt';
import { colors, personIconColors, type ColorScheme } from '../src/ui/tokens';

// npm run people:icons-preview -- <out.html>
// Writes a page with every drawn People of the Bible logo (D96), by day and by night, at the
// app's sizes, from the same data the app draws. Nothing leaves this PC.

const out = resolve(process.argv[2] ?? 'dist/people-icons.html');
const names = process.argv.slice(3);
const icons = names.length > 0 ? names : Object.keys(PERSON_ART);

function svg(icon: string, scheme: ColorScheme, size: number): string {
  const tones = personIconColors[scheme];
  const paths = (PERSON_ART[icon] ?? [])
    .map(
      (s) =>
        `<path d="${s.d}" fill="${s.fill ? tones[s.fill] : 'none'}"${
          s.stroke ? ` stroke="${tones[s.stroke]}" stroke-width="${s.width ?? 1}"` : ''
        }/>`,
    )
    .join('');
  const inner = size * 0.75;
  return `<div class="tile" style="width:${size}px;height:${size}px;background:${tones.tile}"><svg width="${inner}" height="${inner}" viewBox="0 0 48 48" stroke-linejoin="round" stroke-linecap="round">${paths}</svg></div>`;
}

function panel(scheme: ColorScheme): string {
  const c = colors[scheme];
  const rows = icons
    .map(
      (icon) =>
        `<div class="cell">${svg(icon, scheme, 128)}${svg(icon, scheme, 64)}${svg(icon, scheme, 40)}<span style="color:${c.textMuted}">${icon}</span></div>`,
    )
    .join('');
  return `<section style="background:${c.background};color:${c.text}"><h2>${scheme === 'light' ? 'Day' : 'Night'}</h2><div class="grid">${rows}</div></section>`;
}

writeFileSync(
  out,
  `<!DOCTYPE html><html><head><meta charset="utf-8"><title>People of the Bible logos</title><style>
body{margin:0;font-family:system-ui,sans-serif}section{padding:24px}h2{margin:0 0 16px}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:24px}.cell{display:flex;flex-direction:column;align-items:center;gap:10px}
.tile{border-radius:16px;display:flex;align-items:center;justify-content:center}span{font-size:14px}
</style></head><body>${panel('light')}${panel('dark')}</body></html>`,
);
process.stdout.write(`People logos (${icons.length}): ${out}\n`);
