import { render, screen, userEvent } from '@testing-library/react-native';

import { AccountScreen } from './AccountScreen';

function setup(unsaved: number) {
  return {
    email: 'a@example.com',
    unsavedCount: jest.fn(() => Promise.resolve(unsaved)),
    signOut: jest.fn(() => Promise.resolve()),
    onSignedOut: jest.fn(),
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
});
