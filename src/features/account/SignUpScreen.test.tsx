import { render, screen, userEvent } from '@testing-library/react-native';

import { err, ok } from '@/lib/result';

import { SignUpScreen, type SignUpScreenProps } from './SignUpScreen';

function setup(overrides: Partial<SignUpScreenProps> = {}) {
  const props: SignUpScreenProps = {
    mode: 'sign_up',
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
    ...overrides,
  };
  return props;
}

async function tickAll() {
  for (const box of screen.getAllByRole('checkbox')) await userEvent.press(box);
}

describe('SignUpScreen (S11)', () => {
  it('R25, R27, D22: Apple and Google stay off until all three boxes are ticked', async () => {
    const props = setup();
    await render(<SignUpScreen {...props} />);
    expect(screen.getByRole('header', { name: 'Save your progress' })).toBeOnTheScreen();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByRole('checkbox', { name: 'I am 16 or older' })).toBeOnTheScreen();
    const google = screen.getByRole('button', { name: 'Sign in with Google' });
    const apple = screen.getByRole('button', { name: 'Sign in with Apple' });
    expect(google).toBeDisabled();
    expect(apple).toBeDisabled();
    await userEvent.press(screen.getByRole('checkbox', { name: /stores my learning progress/ }));
    await userEvent.press(screen.getByRole('checkbox', { name: 'I accept the terms' }));
    expect(google).toBeDisabled();
    await userEvent.press(screen.getByRole('checkbox', { name: 'I am 16 or older' }));
    expect(google).toBeEnabled();
    expect(apple).toBeEnabled();
    await userEvent.press(google);
    expect(props.onProvider).toHaveBeenCalledWith('google');
    expect(props.onDone).toHaveBeenCalled();
  });

  it('R27: the privacy policy and terms open as links', async () => {
    const props = setup();
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('link', { name: 'Privacy policy' }));
    await userEvent.press(screen.getByRole('link', { name: 'Terms' }));
    expect(props.onOpenLink).toHaveBeenNthCalledWith(1, 'https://example.com/privacy');
    expect(props.onOpenLink).toHaveBeenNthCalledWith(2, 'https://example.com/terms');
  });

  it('R25: Android shows only Google', async () => {
    await render(<SignUpScreen {...setup({ appleShown: false })} />);
    expect(screen.queryByRole('button', { name: 'Sign in with Apple' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeOnTheScreen();
  });

  it('D58: signing in from S01 needs no boxes; an account without consent then asks for them', async () => {
    const props = setup({
      mode: 'sign_in',
      onProvider: jest.fn(() => Promise.resolve(ok('consent' as const))),
    });
    await render(<SignUpScreen {...props} />);
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    await userEvent.press(screen.getByRole('button', { name: 'Sign in with Apple' }));
    expect(props.onDone).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'One more step' })).toBeOnTheScreen();
    const go = screen.getByRole('button', { name: 'Continue' });
    expect(go).toBeDisabled();
    await tickAll();
    await userEvent.press(go);
    expect(props.onAccept).toHaveBeenCalled();
    expect(props.onDone).toHaveBeenCalled();
  });

  it('D58: failed cancellation offers retry without accepting consent', async () => {
    const onCancel = jest
      .fn()
      .mockResolvedValueOnce(err({ kind: 'offline' }))
      .mockResolvedValueOnce(ok(true));
    const props = setup({ mode: 'consent', onCancel });
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn’t confirm/i);
    await userEvent.press(screen.getByRole('button', { name: 'Retry cancellation' }));
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(props.onAccept).not.toHaveBeenCalled();
  });

  it('D58: Cancel on the boxes calls cancel', async () => {
    const props = setup({ mode: 'consent' });
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onCancel).toHaveBeenCalled();
  });

  it('offline shows a calm message; a cancelled sheet shows nothing', async () => {
    const onProvider = jest
      .fn()
      .mockResolvedValueOnce(err({ kind: 'cancelled' }))
      .mockResolvedValueOnce(err({ kind: 'offline' }));
    await render(<SignUpScreen {...setup({ onProvider })} />);
    await tickAll();
    const google = screen.getByRole('button', { name: 'Sign in with Google' });
    await userEvent.press(google);
    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.press(google);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'No connection. Try again when you are online.',
    );
  });
  it('D58: a failed Continue on the boxes says the choice was not saved', async () => {
    const onAccept = jest.fn(() => Promise.resolve(err({ kind: 'server' as const })));
    await render(<SignUpScreen {...setup({ mode: 'consent', onAccept })} />);
    await tickAll();
    await userEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your choice could not be saved. Please try again.',
    );
  });

  it('D63: after sign-in, unsaved lessons from another account are offered for deletion', async () => {
    const props = setup({ mode: 'sign_in', otherAccountsLessons: jest.fn(() => 2) });
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(
      screen.getByRole('header', {
        name: 'There are 2 unsaved lessons from another account on this phone. Delete them?',
      }),
    ).toBeOnTheScreen();
    expect(props.onDone).not.toHaveBeenCalled();
    await userEvent.press(screen.getByRole('button', { name: 'Delete them' }));
    expect(props.onDeleteOtherAccountsLessons).toHaveBeenCalled();
    expect(props.onDone).toHaveBeenCalled();
  });

  it('D63: "Keep" deletes nothing; they stay unsent and the question comes back at the next sign-in', async () => {
    const props = setup({ mode: 'sign_in', otherAccountsLessons: jest.fn(() => 1) });
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Sign in with Google' }));
    expect(
      screen.getByText('There is 1 unsaved lesson from another account on this phone. Delete it?'),
    ).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Keep it' }));
    expect(props.onDeleteOtherAccountsLessons).not.toHaveBeenCalled();
    expect(props.onDone).toHaveBeenCalled();
  });

  it('D57, D59: Cancel on new terms asks before losing unsaved lessons', async () => {
    const props = setup({ mode: 'consent', unsavedBeforeCancel: jest.fn(() => 2) });
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('2 lessons are not saved yet')).toBeOnTheScreen();
    expect(props.onCancel).not.toHaveBeenCalled();
    await userEvent.press(screen.getByRole('button', { name: 'Sign out and lose them' }));
    expect(props.onCancel).toHaveBeenCalled();
  });

  it('D58: with nothing to lose, Cancel goes straight on', async () => {
    const props = setup({ mode: 'consent' });
    await render(<SignUpScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.onCancel).toHaveBeenCalled();
  });

  it('D81: local test account buttons stay hidden unless passed, and respect consent checkboxes', async () => {
    await render(<SignUpScreen {...setup()} />);
    expect(screen.queryByRole('button', { name: 'Test A' })).toBeNull();

    const onLocalAccount = jest.fn(() => Promise.resolve(ok('done' as const)));
    const props = setup({
      localAccounts: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C' },
      ],
      onLocalAccount,
    });
    await render(<SignUpScreen {...props} />);
    const btnA = screen.getByRole('button', { name: 'Test A' });
    expect(btnA).toBeDisabled();
    await tickAll();
    expect(btnA).toBeEnabled();
    await userEvent.press(btnA);
    expect(onLocalAccount).toHaveBeenCalledWith('a');
    expect(props.onDone).toHaveBeenCalled();
  });
});
