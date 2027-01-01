import { render, screen, userEvent } from '@testing-library/react-native';

import { i18n } from '@/i18n';
import { ok } from '@/lib/result';
import { ThemeOverride } from '@/ui/theme';

import { SignUpScreen, type SignUpScreenProps } from './SignUpScreen';

function setup(overrides: Partial<SignUpScreenProps> = {}) {
  const props: SignUpScreenProps = {
    mode: 'start',
    appleShown: true,
    googleShown: true,
    privacyUrl: 'https://example.com/privacy',
    termsUrl: 'https://example.com/terms',
    onProvider: jest.fn(() => Promise.resolve(ok('done' as const))),
    onAccept: jest.fn(() => Promise.resolve(ok('done' as const))),
    onCancel: jest.fn(() => Promise.resolve(ok(true as const))),
    onOpenLink: jest.fn(),
    onDone: jest.fn(),
    otherAccountsLessons: jest.fn(() => 0),
    unsavedBeforeCancel: jest.fn(() => 0),
    onDeleteOtherAccountsLessons: jest.fn(),
    onNotNow: jest.fn(),
    email: {
      signUp: jest.fn(),
      confirm: jest.fn(),
      signIn: jest.fn(),
      sendReset: jest.fn(),
      reset: jest.fn(),
      resend: jest.fn(),
    },
    ...overrides,
  };
  return props;
}

/** Whether an element sits in the page's scroll view (at 200% text a footer could push it off). */
function insideScroll(element: { parent: unknown }): boolean {
  let node = element.parent as { type?: unknown; parent: unknown } | null;
  while (node) {
    if (node.type === 'RCTScrollView') return true;
    node = node.parent as { type?: unknown; parent: unknown } | null;
  }
  return false;
}

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('the start page (D106)', () => {
  it('D106: the lamp, a welcome, Apple, Google, email and a clear "Continue as a guest"', async () => {
    const props = setup();
    await render(<SignUpScreen {...props} />);
    expect(screen.getByRole('header', { name: 'Welcome to Bible Steps' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Sign in with Apple' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Continue with email' })).toBeEnabled();
    const guest = screen.getByRole('button', { name: 'Continue as a guest' });
    expect(screen.getByText('As a guest, your progress is only on this phone.')).toBeOnTheScreen();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    await userEvent.press(guest);
    expect(props.onNotNow).toHaveBeenCalled();
  });

  it('R27, D22, D58: a new account gets the three boxes right after signing in', async () => {
    const props = setup({ onProvider: jest.fn(() => Promise.resolve(ok('consent' as const))) });
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(props.onProvider).toHaveBeenCalledWith('google');
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByRole('checkbox', { name: 'I am 16 or older' })).toBeOnTheScreen();
    // No guest way out once an account is signed in: Cancel (D58) is the way back.
    expect(screen.queryByRole('button', { name: 'Continue as a guest' })).toBeNull();
    expect(props.onDone).not.toHaveBeenCalled();
    for (const box of screen.getAllByRole('checkbox')) await userEvent.press(box);
    await userEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(props.onAccept).toHaveBeenCalled();
    expect(props.onDone).toHaveBeenCalled();
  });

  it('D106: an existing account with consent goes straight on', async () => {
    const props = setup();
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Sign in with Apple' }));
    expect(props.onDone).toHaveBeenCalled();
  });

  it('D106: Android shows no Apple button', async () => {
    await render(<SignUpScreen {...setup({ appleShown: false })} />);
    expect(screen.queryByRole('button', { name: 'Sign in with Apple' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeOnTheScreen();
  });

  it.each(['light', 'dark'] as const)(
    'D106, D28: in Armenian (%s theme) every button scrolls with the page, none is pinned in a footer',
    async (scheme) => {
      await i18n.changeLanguage('hy');
      await render(
        <ThemeOverride scheme={scheme}>
          <SignUpScreen {...setup()} />
        </ThemeOverride>,
      );
      for (const name of ['Շարունակել որպես հյուր', 'Շարունակել էլ. փոստով']) {
        expect(insideScroll(screen.getByRole('button', { name }))).toBe(true);
      }
      expect(insideScroll(screen.getByRole('header'))).toBe(true);
    },
  );

  it('D106: (check of the check) S11 in sign-up mode keeps its buttons in the footer', async () => {
    await render(<SignUpScreen {...setup({ mode: 'sign_up' })} />);
    expect(insideScroll(screen.getByRole('button', { name: 'Sign in with Google' }))).toBe(false);
  });
});
