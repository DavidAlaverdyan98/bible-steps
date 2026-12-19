import { fireEvent, render, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';

import { setUiLanguage } from '@/i18n';
import { LevelBanner } from './LevelBanner';

jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(() => Promise.resolve()) }));
afterEach(() => setUiLanguage('en'));

it.each([
  ['en', 'Your path, lit one step at a time', 'Psalm', 111, '1 lamp lit', '2 lamps lit'],
  [
    'hy',
    'Քո ճանապարհը՝ լուսավորված քայլ առ քայլ',
    'Սաղմոս',
    2860,
    'Վառված է 1 ճրագ',
    'Վառված է 2 ճրագ',
  ],
] as const)(
  'R14, D25, D68: %s has the original line, plural count and a word-only reader link',
  async (lang, line, label, version, one, two) => {
    await setUiLanguage(lang);
    const banner = (lit: number) => <LevelBanner lang={lang} level={1} title="Sample" lit={lit} />;
    const view = await render(banner(1));
    expect(screen.getByText(one)).toBeOnTheScreen();
    await view.rerender(banner(2));
    expect(screen.getByText(two)).toBeOnTheScreen();
    expect(screen.getByText(line)).toBeOnTheScreen();
    expect(screen.queryByText(/\d+:\d+/)).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: label }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
      `https://www.bible.com/bible/${version}/PSA.119.105`,
    );
  },
);
