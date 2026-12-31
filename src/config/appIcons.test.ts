import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { colors } from '@/ui/tokens';

/* Audit issue 1: the app's own icon and splash, not Expo's template. The splash background is the
   app's own background, so the first screen appears without a flash of another colour. */

const ROOT = join(__dirname, '..', '..');
type Plugin = string | [string, Record<string, unknown>];
type AppJson = {
  expo: {
    icon: string;
    ios: { icon: string };
    android: { adaptiveIcon: Record<string, string> };
    plugins: Plugin[];
  };
};
const app = (JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')) as AppJson).expo;

function splash(): Record<string, unknown> {
  const entry = app.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen');
  if (!Array.isArray(entry)) throw new Error('expo-splash-screen is not configured');
  return entry[1];
}

/** Width, height and colour type from a PNG's header. */
function pngHeader(path: string) {
  const bytes = readFileSync(join(ROOT, path));
  expect(bytes.toString('ascii', 1, 4)).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colorType: bytes[25] };
}

describe('app icon and splash (audit issue 1)', () => {
  it("D29: the splash background is the app's background, by day and at night", () => {
    const config = splash();
    expect(config.backgroundColor).toBe(colors.light.background);
    expect(config.dark).toMatchObject({ backgroundColor: colors.dark.background });
  });

  it('the iPhone icon is our own 1024 px PNG without transparency (App Store rule)', () => {
    expect(app.ios.icon).toBe(app.icon);
    // Colour type 2: RGB, no alpha channel.
    expect(pngHeader(app.icon)).toEqual({ width: 1024, height: 1024, colorType: 2 });
  });

  it('the Android adaptive icon, monochrome icon and splash images are 1024 px PNGs', () => {
    const { foregroundImage, backgroundImage, monochromeImage } = app.android.adaptiveIcon;
    for (const path of [foregroundImage, backgroundImage, monochromeImage, splash().image]) {
      expect(pngHeader(String(path))).toMatchObject({ width: 1024, height: 1024 });
    }
  });
});
