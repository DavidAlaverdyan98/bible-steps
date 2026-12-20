import { render, screen, within } from '@testing-library/react-native';
import * as RN from 'react-native';

import { i18n } from '@/i18n';
import { formatNumber } from '@/i18n/format';
import { ThemeOverride } from '@/ui/theme';

import { StatTiles } from './StatTiles';

afterEach(async () => {
  jest.restoreAllMocks();
  await i18n.changeLanguage('en');
});

it.each(['hy', 'en'] as const)(
  'D86, D87: all three %s cards stretch to one height with 200%% text',
  async (lang) => {
    jest
      .spyOn(RN, 'useWindowDimensions')
      .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
    await i18n.changeLanguage(lang);
    await render(
      <ThemeOverride scheme="dark">
        <StatTiles totals={{ lessons: 123, minutes: 1234567, bestStreak: 12, firstDay: null }} />
      </ThemeOverride>,
    );
    const labels = [
      i18n.t('me.statLessonsLabel', { count: 123 }),
      i18n.t('me.statMinutesLabel', { count: 1234567 }),
      i18n.t('me.statBestLabel', { count: 12 }),
    ];
    const words = [
      i18n.t('me.statLessons', { count: 123 }),
      i18n.t('me.statMinutes', { count: 1234567 }),
      lang === 'hy' ? 'լավագույն շարք' : 'best streak',
    ];
    const row = screen.getByLabelText(labels[0]!).parent;
    expect(row).toHaveStyle({ flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'stretch' });
    labels.forEach((label, index) => {
      const tile = screen.getByLabelText(label);
      expect(tile.parent).toBe(row);
      expect(tile).toHaveStyle({ flex: 1, minWidth: 0 });
      const word = within(tile).getByText(words[index]!);
      expect(word).toHaveProp('numberOfLines', 2);
      expect(word).toHaveProp('adjustsFontSizeToFit', true);
      // Both the surface and its 3D edge must fill the height of the tile.
      expect(word.parent).toHaveStyle({ flexGrow: 1 });
      expect(word.parent?.parent).toHaveStyle({ flexGrow: 1 });
    });
    const minutes = screen.getByText(formatNumber(1234567, lang));
    expect(minutes).toHaveProp('numberOfLines', 1);
    expect(minutes).toHaveProp('adjustsFontSizeToFit', true);
  },
);
