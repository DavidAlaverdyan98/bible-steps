import { render, screen } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';

import { ThemeOverride, useTheme } from './theme';
import { colors, courseColors } from './tokens';

function Probe() {
  const theme = useTheme();
  return (
    <RNText>
      {theme.scheme} {theme.colors.background} {theme.course('simple-bible').fill}
    </RNText>
  );
}

describe('useTheme', () => {
  it('follows the phone (light in tests)', async () => {
    await render(<Probe />);
    expect(
      screen.getByText(
        `light ${colors.light.background} ${courseColors.light['simple-bible'].fill}`,
      ),
    ).toBeOnTheScreen();
  });

  it('can be forced to dark', async () => {
    await render(
      <ThemeOverride scheme="dark">
        <Probe />
      </ThemeOverride>,
    );
    expect(
      screen.getByText(`dark ${colors.dark.background} ${courseColors.dark['simple-bible'].fill}`),
    ).toBeOnTheScreen();
  });
});
