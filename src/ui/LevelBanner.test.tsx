import { render, screen } from '@testing-library/react-native';

import { setUiLanguage } from '@/i18n';
import { LevelBanner } from './LevelBanner';

afterEach(() => setUiLanguage('en'));

it.each([
  ['en', '1 of 7 lamps lit', '2 of 7 lamps lit', '0 lamps lit'],
  ['hy', 'Վառված է 7 ճրագից 1-ը', 'Վառված է 7 ճրագից 2-ը', 'Վառված է 0 ճրագ'],
] as const)(
  'R14: %s shows only the level, title and lamps lit of the level (D68)',
  async (lang, one, two, waiting) => {
    await setUiLanguage(lang);
    const banner = (lit: number, total = 7) => (
      <LevelBanner level={1} title="Sample" lit={lit} total={total} />
    );
    const view = await render(banner(1));
    expect(screen.getByText(one)).toBeOnTheScreen();
    await view.rerender(banner(2));
    expect(screen.getByText(two)).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: /Sample/ })).toBeOnTheScreen();
    expect(screen.getAllByText(/.+/)).toHaveLength(3);
    expect(screen.queryByText(/\d+:\d+/)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    // A level whose pack is not downloaded has no lessons to count yet.
    await view.rerender(banner(0, 0));
    expect(screen.getByText(waiting)).toBeOnTheScreen();
  },
);

it('S05: the gold bar repeats the words, so screen readers skip it', async () => {
  await render(<LevelBanner level={1} title="Sample" lit={2} total={7} />);
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.getByRole('progressbar', { includeHiddenElements: true })).toHaveProp(
    'accessibilityValue',
    { min: 0, max: 7, now: 2 },
  );
});
