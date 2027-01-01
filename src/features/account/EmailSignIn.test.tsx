import { act, render, screen, userEvent } from '@testing-library/react-native';
import * as RN from 'react-native';

import { i18n } from '@/i18n';
import { err, ok } from '@/lib/result';

import { EmailSignIn, type EmailActions, type EmailSignInProps } from './EmailSignIn';

/* D105: the email panel on S11: sign up, the code, resend, sign in and "Forgot password". */

let clock = 1_000_000;

function setup(actions: Partial<EmailActions> = {}, start: 'sign_up' | 'sign_in' = 'sign_up') {
  const all: EmailActions = {
    signUp: jest.fn(() => Promise.resolve(ok('code_sent' as const))),
    confirm: jest.fn(() => Promise.resolve(ok('done' as const))),
    signIn: jest.fn(() => Promise.resolve(ok('done' as const))),
    sendReset: jest.fn(() => Promise.resolve(ok('code_sent' as const))),
    reset: jest.fn(() => Promise.resolve(ok('done' as const))),
    resend: jest.fn(() => Promise.resolve(ok(true as const))),
    ...actions,
  };
  const props: EmailSignInProps = {
    start,
    actions: all,
    now: () => clock,
    onSignedIn: jest.fn(),
    onBack: jest.fn(),
  };
  return props;
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

async function fillSignUp(u: ReturnType<typeof user>) {
  await u.type(screen.getByLabelText('Email'), 'ani@example.com');
  await u.type(screen.getByLabelText('Password'), 'long-enough-1');
  await u.press(screen.getByRole('button', { name: 'Create account' }));
}

beforeEach(() => {
  jest.useFakeTimers();
  clock = 1_000_000;
});
afterEach(() => {
  jest.useRealTimers();
});

describe('EmailSignIn', () => {
  it('D105: sign-up sends a code, then the code signs in', async () => {
    const props = setup();
    await render(<EmailSignIn {...props} />);
    const u = user();
    await fillSignUp(u);
    expect(props.actions.signUp).toHaveBeenCalledWith('ani@example.com', 'long-enough-1');
    expect(screen.getByRole('header', { name: 'Enter the code' })).toBeOnTheScreen();
    expect(
      screen.getByText(/We sent a 6-digit code to ani@example.com\. It works for 15/),
    ).toBeOnTheScreen();
    const confirm = screen.getByRole('button', { name: 'Confirm' });
    expect(confirm).toBeDisabled();
    await u.type(screen.getByLabelText('6-digit code'), '123456');
    await u.press(confirm);
    expect(props.actions.confirm).toHaveBeenCalledWith(
      'ani@example.com',
      '123456',
      'long-enough-1',
    );
    expect(props.onSignedIn).toHaveBeenCalledWith('done');
  });

  it('D105: the code field shows a numbers keyboard and offers the code from the email', async () => {
    await render(<EmailSignIn {...setup()} />);
    await fillSignUp(user());
    const field = screen.getByLabelText('6-digit code');
    expect(field.props.keyboardType).toBe('number-pad');
    expect(field.props.autoComplete).toBe('one-time-code');
    expect(field.props.textContentType).toBe('oneTimeCode');
  });

  it('D105: a pasted code with a space or a dash works', async () => {
    const props = setup();
    await render(<EmailSignIn {...props} />);
    await fillSignUp(user());
    const field = screen.getByLabelText('6-digit code');
    await act(() => field.props.onChangeText('123 456'));
    expect(screen.getByLabelText('6-digit code').props.value).toBe('123456');
    await act(() => field.props.onChangeText('Code: 654-321'));
    expect(screen.getByLabelText('6-digit code').props.value).toBe('654321');
  });

  it('D105: no code? Check spam, sign in or reset the password', async () => {
    const props = setup();
    await render(<EmailSignIn {...props} />);
    const u = user();
    await fillSignUp(u);
    expect(
      screen.getByText(
        'No code? Check spam. You may already have an account: sign in or reset your password.',
      ),
    ).toBeOnTheScreen();
    await u.press(screen.getByRole('button', { name: 'Reset password' }));
    expect(screen.getByRole('header', { name: 'Reset your password' })).toBeOnTheScreen();
  });

  it('D105: a new code can be asked for after 60 seconds', async () => {
    const props = setup();
    await render(<EmailSignIn {...props} />);
    const u = user();
    await fillSignUp(u);
    expect(screen.getByRole('button', { name: 'Send a new code in 60 s' })).toBeDisabled();
    clock += 30_000;
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByRole('button', { name: 'Send a new code in 30 s' })).toBeDisabled();
    clock += 30_000;
    await act(() => jest.advanceTimersByTime(1000));
    await u.press(screen.getByRole('button', { name: 'Send a new code' }));
    expect(props.actions.resend).toHaveBeenCalledWith('ani@example.com', 'signup');
    expect(screen.getByText('We sent a new code.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Send a new code in 60 s' })).toBeDisabled();
  });

  it('D105: a wrong code and too many tries get friendly messages', async () => {
    const confirm = jest
      .fn()
      .mockResolvedValueOnce(err({ kind: 'bad_code' }))
      .mockResolvedValueOnce(err({ kind: 'too_many' }));
    const props = setup({ confirm });
    await render(<EmailSignIn {...props} />);
    const u = user();
    await fillSignUp(u);
    await u.type(screen.getByLabelText('6-digit code'), '000000');
    await u.press(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'That code is not right or has expired. Check it, or send a new one.',
    );
    await u.press(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Too many tries. Please wait a few minutes, then try again.',
    );
    expect(props.onSignedIn).not.toHaveBeenCalled();
  });

  it('D105: a too-long password says why (Armenian and Russian letters count double)', async () => {
    const props = setup({
      signUp: jest.fn(() => Promise.resolve(err({ kind: 'password_long' as const }))),
    });
    await render(<EmailSignIn {...props} />);
    await fillSignUp(user());
    expect(screen.getByRole('alert')).toHaveTextContent(/Armenian and Russian letters take double/);
  });

  it('D105: the password can be shown and hidden', async () => {
    await render(<EmailSignIn {...setup()} />);
    const u = user();
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
    await u.press(screen.getByRole('button', { name: 'Show password' }));
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
    await u.press(screen.getByRole('button', { name: 'Hide password' }));
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
  });

  it('D105: sign-in errors stay general', async () => {
    const props = setup(
      { signIn: jest.fn(() => Promise.resolve(err({ kind: 'bad_credentials' as const }))) },
      'sign_in',
    );
    await render(<EmailSignIn {...props} />);
    const u = user();
    await u.type(screen.getByLabelText('Email'), 'nobody@example.com');
    await u.type(screen.getByLabelText('Password'), 'whatever-1');
    await u.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The email or password is not right. Try again, or reset your password.',
    );
  });

  it('D105: the right password on an unconfirmed address goes to the code', async () => {
    const props = setup(
      { signIn: jest.fn(() => Promise.resolve(err({ kind: 'not_confirmed' as const }))) },
      'sign_in',
    );
    await render(<EmailSignIn {...props} />);
    const u = user();
    await u.type(screen.getByLabelText('Email'), 'ani@example.com');
    await u.type(screen.getByLabelText('Password'), 'right-pass-1');
    await u.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getByRole('header', { name: 'Enter the code' })).toBeOnTheScreen();
    expect(
      screen.getByText('Please confirm your email first. We sent you a new code.'),
    ).toBeOnTheScreen();
  });

  it('D105: "Forgot password" sends a code, then the code and a new password sign in', async () => {
    const props = setup({}, 'sign_in');
    await render(<EmailSignIn {...props} />);
    const u = user();
    await u.press(screen.getByRole('button', { name: 'Forgot password?' }));
    await u.type(screen.getByLabelText('Email'), 'ani@example.com');
    await u.press(screen.getByRole('button', { name: 'Send code' }));
    expect(props.actions.sendReset).toHaveBeenCalledWith('ani@example.com');
    expect(
      screen.getByText(/If ani@example.com has an account, we sent it a 6-digit code/),
    ).toBeOnTheScreen();
    await u.type(screen.getByLabelText('6-digit code'), '123456');
    await u.type(screen.getByLabelText('New password'), 'new-pass-123');
    await u.press(screen.getByRole('button', { name: 'Save new password' }));
    expect(props.actions.reset).toHaveBeenCalledWith('ani@example.com', '123456', 'new-pass-123');
    expect(props.onSignedIn).toHaveBeenCalledWith('done');
  });

  it('D105: Back returns to the other ways of signing in', async () => {
    const props = setup();
    await render(<EmailSignIn {...props} />);
    await user().press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it.each(['hy', 'ru'] as const)('D99, D105: the code step in %s', async (lang) => {
    await i18n.changeLanguage(lang);
    try {
      await render(<EmailSignIn {...setup()} />);
      const u = user();
      await u.type(screen.getByLabelText(i18n.t('account.email.emailLabel')), 'ani@example.com');
      await u.type(screen.getByLabelText(i18n.t('account.email.passwordLabel')), 'long-enough-1');
      await u.press(screen.getByRole('button', { name: i18n.t('account.email.createAccount') }));
      expect(screen.getByText(i18n.t('account.email.noCode'))).toBeOnTheScreen();
      expect(screen.getByLabelText(i18n.t('account.email.codeLabel'))).toBeOnTheScreen();
    } finally {
      await i18n.changeLanguage('en');
    }
  });

  it('D105: on a small phone with 200% text, fields grow with the text and Show wraps below', async () => {
    const spy = jest
      .spyOn(RN, 'useWindowDimensions')
      .mockReturnValue({ width: 320, height: 568, fontScale: 2, scale: 2 });
    try {
      await render(<EmailSignIn {...setup()} />);
      const field = screen.getByLabelText('Password');
      expect(field.props.maxFontSizeMultiplier).toBe(2);
      expect(field).toHaveStyle({ flexGrow: 1, flexBasis: 160 });
      let row = field.parent;
      while (row && RN.StyleSheet.flatten(row.props.style)?.flexWrap !== 'wrap') row = row.parent;
      expect(row).not.toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
});
