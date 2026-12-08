import { render, screen } from '@testing-library/react-native';

import { Text } from './Text';
import { colors, fontFamily, maxFontSizeMultiplier } from './tokens';

describe('Text', () => {
  it('D28: uses the Noto Sans Armenian weight of its variant and grows to 200%', async () => {
    await render(<Text variant="button">Ստուգել Check</Text>);
    const text = screen.getByText('Ստուգել Check');
    expect(text).toHaveStyle({ fontFamily: fontFamily[800], fontSize: 19 });
    expect(text.props.maxFontSizeMultiplier).toBe(maxFontSizeMultiplier);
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
