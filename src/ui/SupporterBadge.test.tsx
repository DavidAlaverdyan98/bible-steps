import { render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { StyleSheet } from 'react-native';

import { setUiLanguage } from '@/i18n';

import { contrastRatio } from './contrast';
import { badgePx, SupporterBadge, type SupporterBadgeSize } from './SupporterBadge';
import { heroColors, sizes, supporterBadgeColors } from './tokens';

afterEach(() => setUiLanguage('en'));

describe('SupporterBadge (D92)', () => {
  it('D92: is an image read aloud as "Supporter", in Armenian too', async () => {
    await render(<SupporterBadge />);
    expect(screen.getByRole('image', { name: 'Supporter' })).toBeOnTheScreen();
    await setUiLanguage('hy');
    await render(<SupporterBadge />);
    expect(screen.getByRole('image', { name: 'Աջակից' })).toBeOnTheScreen();
  });

  it.each(Object.keys(sizes.supporterBadge) as SupporterBadgeSize[])(
    'D92: size %s is drawn at its size for the phone’s text size',
    async (size) => {
      await render(<SupporterBadge size={size} />);
      const style = StyleSheet.flatten(screen.getByRole('image').props.style) as { width: number };
      expect(style.width).toBe(badgePx(size, ReactNative.Dimensions.get('window').fontScale));
    },
  );

  it.each([
    [0.85, 18],
    [1, 18],
    [1.5, 27],
    [2, 36],
    [3, 36],
  ])(
    'AGENTS #8: inline, at text size %d×, it is %i px (never under 18, up to 200%%)',
    (scale, px) => {
      expect(badgePx('inline', scale)).toBe(px);
      expect(badgePx('l', scale)).toBe(sizes.supporterBadge.l);
    },
  );

  it('D92: the flame and the petals stand out from the disc (3:1), so it reads when small', () => {
    const { disc, petal } = supporterBadgeColors;
    expect(contrastRatio(petal, disc)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(heroColors.flameMiddle, disc)).toBeGreaterThanOrEqual(3);
  });
});
