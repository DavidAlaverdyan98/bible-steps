import { fireEvent, render, screen, within } from '@testing-library/react-native';
import * as RN from 'react-native';

import { i18n } from '@/i18n';
import { lampStyle } from '@/ui/hero/lampStyles';
import { ThemeOverride } from '@/ui/theme';
import { colors, sizes, type ColorScheme } from '@/ui/tokens';

import { SupportCard } from './SupportCard';

afterEach(async () => {
  jest.restoreAllMocks();
  await i18n.changeLanguage('en');
});

const EN = {
  title: 'Keep the lamp burning',
  body: 'Help keep Simple Bible and Deeper Bible free for everyone.',
  action: 'Support',
};
const HY = {
  title: 'Օգնեք, որ ճրագը վառ մնա',
  body: 'Օգնեք, որ «Պարզ Աստվածաշունչ» և «Խորացված Աստվածաշունչ» դասընթացները բոլորի համար անվճար մնան։',
  action: 'Աջակցել',
};

describe('the Support card on Me (D92)', () => {
  it('D92: one button for screen readers: the action, the title and the sentence', async () => {
    const onPress = jest.fn();
    await render(<SupportCard onPress={onPress} />);
    const card = screen.getByRole('button', { name: `${EN.action}. ${EN.title}. ${EN.body}` });
    expect(screen.getByText(EN.title)).toBeOnTheScreen();
    expect(screen.getByText(EN.body)).toBeOnTheScreen();
    expect(screen.getByText(EN.action)).toBeOnTheScreen();
    // Only one button: the gold one is drawn, not a second stop for screen readers.
    expect(screen.getAllByRole('button')).toHaveLength(1);
    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('D92: says "support", never "donate" or "charity", in either language', async () => {
    for (const lang of ['en', 'hy'] as const) {
      await i18n.changeLanguage(lang);
      const words = Object.values(i18n.getResource(lang, 'translation', 'support.card') as object);
      expect(words.join(' ')).not.toMatch(/donat|charit|նվիրաբեր|բարեգործ/i);
    }
  });

  it('D92: the button is the original lamp’s collar gold in both themes', () => {
    for (const scheme of ['light', 'dark'] as const) {
      expect(colors[scheme].supportAction).toBe(lampStyle('original').colors.collar);
    }
  });

  it('D92: shows the supporter badge (not the lamp), hidden from screen readers', async () => {
    await render(<SupportCard onPress={jest.fn()} />);
    const badge = screen.getByTestId('support-card-badge', { includeHiddenElements: true });
    expect(badge).toHaveProp('accessibilityElementsHidden', true);
    expect(
      within(badge).getByRole('image', { name: 'Supporter', includeHiddenElements: true }),
    ).toHaveStyle({ width: sizes.supporterBadge.m, height: sizes.supporterBadge.m });
    expect(screen.queryByTestId(/^hero-/, { includeHiddenElements: true })).toBeNull();
    // Only the card's own name is read: the badge's "Supporter" is not.
    expect(screen.queryByLabelText('Supporter')).toBeNull();
  });

  it.each<[number, ColorScheme]>([
    [320, 'light'],
    [320, 'dark'],
    [390, 'dark'],
  ])(
    'D92, D28: Armenian at %i dp with 200%% text in the %s theme wraps instead of cutting',
    async (width, scheme) => {
      jest
        .spyOn(RN, 'useWindowDimensions')
        .mockReturnValue({ width, height: 640, fontScale: 2, scale: 2 });
      await i18n.changeLanguage('hy');
      await render(
        <ThemeOverride scheme={scheme}>
          <SupportCard onPress={jest.fn()} />
        </ThemeOverride>,
      );
      expect(
        screen.getByRole('button', { name: `${HY.action}. ${HY.title}. ${HY.body}` }),
      ).toBeOnTheScreen();
      for (const text of [HY.title, HY.body, HY.action]) {
        const node = screen.getByText(text);
        expect(node).toHaveProp('maxFontSizeMultiplier', 2);
        expect(node).not.toHaveProp('numberOfLines');
      }
      expect(screen.getByTestId('support-card-words')).toHaveStyle({ flex: 1, minWidth: 0 });
      expect(screen.getByText(HY.action)).toHaveStyle({ color: colors[scheme].onSupportAction });
    },
  );
});
