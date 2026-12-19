import { render, screen } from '@testing-library/react-native';

import { setUiLanguage } from '@/i18n';
import { LevelBanner } from './LevelBanner';

afterEach(() => setUiLanguage('en'));

it.each([
  ['en', '1 lamp lit', '2 lamps lit'],
  ['hy', 'Վառված է 1 ճրագ', 'Վառված է 2 ճրագ'],
] as const)(
  'R14: %s shows only the level, title and plural count (D68)',
  async (lang, one, two) => {
    await setUiLanguage(lang);
    const banner = (lit: number) => <LevelBanner level={1} title="Sample" lit={lit} />;
    const view = await render(banner(1));
    expect(screen.getByText(one)).toBeOnTheScreen();
    await view.rerender(banner(2));
    expect(screen.getByText(two)).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: /Sample/ })).toBeOnTheScreen();
    expect(screen.getAllByText(/.+/)).toHaveLength(3);
    expect(screen.queryByText(/\d+:\d+/)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  },
);
