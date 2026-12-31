import { render, screen, userEvent } from '@testing-library/react-native';

import { ThemeOverride } from '@/ui/theme';

import { AppleSignInButton } from './AppleSignInButton';

/* Audit issue 16: Apple's own button (the mock in jest.setup.ts names it by type and style:
   SIGN_IN 0, SIGN_UP 2; WHITE 0, BLACK 2). */

describe('AppleSignInButton', () => {
  it("R25: Apple's own button, Sign up wording, black by day, with the app's label", async () => {
    const onPress = jest.fn();
    await render(
      <AppleSignInButton label="Sign in with Apple" signUp disabled={false} onPress={onPress} />,
    );
    expect(screen.getByTestId('apple-button-2-2')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Sign in with Apple' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('R25: Sign in wording from S01, white at night', async () => {
    await render(
      <ThemeOverride scheme="dark">
        <AppleSignInButton
          label="Sign in with Apple"
          signUp={false}
          disabled={false}
          onPress={jest.fn()}
        />
      </ThemeOverride>,
    );
    expect(screen.getByTestId('apple-button-0-0')).toBeOnTheScreen();
  });

  it('R27: disabled until the boxes are ticked: says so and ignores a press', async () => {
    const onPress = jest.fn();
    await render(
      <AppleSignInButton label="Sign in with Apple" signUp disabled onPress={onPress} />,
    );
    const button = screen.getByRole('button', { name: 'Sign in with Apple' });
    expect(button).toBeDisabled();
    await userEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
