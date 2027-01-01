import { render, screen, userEvent } from '@testing-library/react-native';

import type { ApiError } from '@/api/backend';
import { err, ok, type Result } from '@/lib/result';

import { AccountScreen } from './AccountScreen';

function setup(unsaved: number, deleted: Result<true, ApiError> = ok(true)) {
  return {
    email: 'a@example.com',
    unsavedCount: jest.fn(() => Promise.resolve(unsaved)),
    signOut: jest.fn(() => Promise.resolve()),
    onSignedOut: jest.fn(),
    deleteAccount: jest.fn(() => Promise.resolve(deleted)),
    onDeleted: jest.fn(),
  };
}

describe('AccountScreen (S13)', () => {
  it('D59: with everything saved, sign-out asks once, then signs out', async () => {
    const props = setup(0);
    await render(<AccountScreen {...props} />);
    expect(screen.getByText('Signed in as a@example.com')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(props.unsavedCount).toHaveBeenCalled();
    expect(screen.getByText('Sign out?')).toBeOnTheScreen();
    // The second "Sign out" is the one in the confirmation sheet.
    const confirm = screen.getAllByRole('button', { name: 'Sign out' }).at(-1);
    if (!confirm) throw new Error('no confirmation');
    await userEvent.press(confirm);
    expect(props.signOut).toHaveBeenCalled();
    expect(props.onSignedOut).toHaveBeenCalled();
  });

  it('D59: unsaved results are counted; Cancel keeps the account', async () => {
    const props = setup(2);
    await render(<AccountScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByText('2 lessons are not saved yet')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.signOut).not.toHaveBeenCalled();
  });

  it('D59: "Sign out and lose them" signs out', async () => {
    const props = setup(1);
    await render(<AccountScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByText('1 lesson is not saved yet')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Sign out and lose them' }));
    expect(props.signOut).toHaveBeenCalled();
    expect(props.onSignedOut).toHaveBeenCalled();
  });

  it('R28: Delete account lists what goes, asks twice, then deletes and goes back to the start', async () => {
    const props = setup(0);
    await render(<AccountScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(screen.getByText('Delete your account?')).toBeOnTheScreen();
    for (const item of [
      'Your account and your consent',
      'Every finished lesson and its minutes',
      'Your streak and your daily history',
      'Your courses and where you are in them',
    ]) {
      expect(screen.getByText(item)).toBeOnTheScreen();
    }
    await userEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(props.deleteAccount).not.toHaveBeenCalled(); // one confirmation is not enough
    expect(screen.getByText('Delete your account for good?')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Delete forever' }));
    expect(props.deleteAccount).toHaveBeenCalledTimes(1);
    expect(props.onDeleted).toHaveBeenCalled();
  });

  it('R28: Cancel at either question deletes nothing', async () => {
    const props = setup(0);
    await render(<AccountScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    await userEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    await userEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await userEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(props.deleteAccount).not.toHaveBeenCalled();
    expect(props.onDeleted).not.toHaveBeenCalled();
  });

  it('R28: offline, it says nothing was deleted and stays on the screen', async () => {
    const props = setup(0, err({ kind: 'offline' }));
    await render(<AccountScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    await userEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await userEvent.press(screen.getByRole('button', { name: 'Delete forever' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'We could not reach the server. Try again when you are online.',
    );
    expect(props.onDeleted).not.toHaveBeenCalled();
  });

  it('R28: with the sign-in ended, it says the deletion is unconfirmed and asks to sign in again', async () => {
    const props = setup(0, err({ kind: 'unauthorized' }));
    await render(<AccountScreen {...props} />);
    await userEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    await userEvent.press(screen.getByRole('button', { name: 'Continue' }));
    await userEvent.press(screen.getByRole('button', { name: 'Delete forever' }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      "We couldn't confirm the deletion. Sign out, sign in again, then delete your account if it's still there.",
    );
    expect(props.onDeleted).not.toHaveBeenCalled();
  });

  it('D105: Change password shows only for accounts made with email', async () => {
    const { rerender } = await render(<AccountScreen {...setup(0)} />);
    expect(screen.queryByRole('button', { name: 'Change password' })).toBeNull();
    const onChangePassword = jest.fn();
    await rerender(<AccountScreen {...setup(0)} onChangePassword={onChangePassword} />);
    await userEvent.press(screen.getByRole('button', { name: 'Change password' }));
    expect(onChangePassword).toHaveBeenCalled();
  });
});
