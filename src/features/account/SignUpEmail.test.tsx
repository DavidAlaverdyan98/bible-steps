import { render, screen, userEvent } from '@testing-library/react-native';

import { ok } from '@/lib/result';

import type { EmailActions } from './EmailSignIn';
import { SignUpScreen, type SignUpScreenProps } from './SignUpScreen';

/* D105: S11 with email, next to Apple and Google. */

const email: EmailActions = {
  signUp: jest.fn(() => Promise.resolve(ok('code_sent' as const))),
  confirm: jest.fn(() => Promise.resolve(ok('done' as const))),
  signIn: jest.fn(() => Promise.resolve(ok('consent' as const))),
  sendReset: jest.fn(() => Promise.resolve(ok('code_sent' as const))),
  reset: jest.fn(() => Promise.resolve(ok('done' as const))),
  resend: jest.fn(() => Promise.resolve(ok(true as const))),
};

function setup(overrides: Partial<SignUpScreenProps> = {}): SignUpScreenProps {
  return {
    mode: 'sign_up',
    appleShown: false,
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
    email,
    now: () => 0,
    ...overrides,
  };
}

async function tickAll() {
  for (const box of screen.getAllByRole('checkbox')) await userEvent.press(box);
}

describe('S11 with email', () => {
  it('R27, D22, D105: email waits for the same three boxes, then opens its panel', async () => {
    await render(<SignUpScreen {...setup()} />);
    const button = screen.getByRole('button', { name: 'Continue with email' });
    expect(button).toBeDisabled();
    await tickAll();
    await userEvent.press(button);
    expect(screen.getByRole('header', { name: 'Sign up with email' })).toBeOnTheScreen();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Sign in with Google' })).toBeNull();
    await userEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  });

  it('D58, D105: an email sign-in from S01 that needs consent shows the boxes', async () => {
    const props = setup({ mode: 'sign_in' });
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Continue with email' }));
    await userEvent.type(screen.getByLabelText('Email'), 'ani@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'right-pass-1');
    await userEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('header', { name: 'One more step' })).toBeOnTheScreen();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(props.onDone).not.toHaveBeenCalled();
  });

  it('D104, D105: "Not now" stays next to email', async () => {
    await render(<SignUpScreen {...setup({ onNotNow: jest.fn() })} />);
    expect(screen.getByRole('button', { name: 'Not now' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue with email' })).toBeOnTheScreen();
  });

  it('D105: no email button when accounts are off', async () => {
    await render(<SignUpScreen {...setup({ email: undefined })} />);
    expect(screen.queryByRole('button', { name: 'Continue with email' })).toBeNull();
  });
});
