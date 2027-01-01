import { render, screen } from '@testing-library/react-native';

import { Text } from './Text';
import { colors, cyrillicFontFamily, fontFamily, fontFamilyFor, maxFontSizeMultiplier } from './tokens';

describe('Text', () => {
  it('D28: uses the Noto Sans Armenian weight of its variant and grows to 200%', async () => {
    await render(<Text variant="button">Ստուգել Check</Text>);
    const text = screen.getByText('Ստուգել Check');
    expect(text).toHaveStyle({ fontFamily: fontFamily[800], fontSize: 19 });
    expect(text.props.maxFontSizeMultiplier).toBe(maxFontSizeMultiplier);
  });

  it('D99: Russian text is drawn in Noto Sans, at the same weight', async () => {
    await render(<Text variant="button">Проверить</Text>);
    expect(screen.getByText('Проверить')).toHaveStyle({ fontFamily: cyrillicFontFamily[800] });
    await render(<Text weight={600}>Учёба</Text>);
    expect(screen.getByText('Учёба')).toHaveStyle({ fontFamily: cyrillicFontFamily[600] });
  });

  it('D99: the font follows the letters, not the app language, in mixed text', async () => {
    await render(<Text>{['Bible Steps', ' — ', 'шаги']}</Text>);
    const outer = screen.getByText('Bible Steps — шаги');
    expect(outer).toHaveStyle({ fontFamily: fontFamily[400] });
    expect(screen.getByText('шаги')).toHaveStyle({ fontFamily: cyrillicFontFamily[400] });
    // The screen reader still reads one text.
    expect(outer.props.children).toHaveLength(2);
  });

  it('D99: text fields pick their font by their letters too', () => {
    expect(fontFamilyFor('Иван', 700)).toBe(cyrillicFontFamily[700]);
    expect(fontFamilyFor('Արամ', 700)).toBe(fontFamily[700]);
    expect(fontFamilyFor('', 700)).toBe(fontFamily[700]);
  });

  it('makes titles headings for screen readers', async () => {
    await render(<Text variant="title">Bible Steps</Text>);
    expect(screen.getByRole('header', { name: 'Bible Steps' })).toBeOnTheScreen();
  });

  it('takes its colour from the theme', async () => {
    await render(<Text color="textMuted">Hint</Text>);
    expect(screen.getByText('Hint')).toHaveStyle({ color: colors.light.textMuted });
  });
});
