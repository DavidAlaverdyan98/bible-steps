import { render, screen, userEvent } from '@testing-library/react-native';

import { err, ok } from '@/lib/result';

import { ChangePasswordScreen } from './ChangePasswordScreen';

async function fill(current: string, next: string) {
  await userEvent.type(screen.getByLabelText('Current password'), current);
  await userEvent.type(screen.getByLabelText('New password'), next);
  await userEvent.press(screen.getByRole('button', { name: 'Save new password' }));
}

describe('ChangePasswordScreen', () => {
  it('D105: the current and the new password change it', async () => {
    const change = jest.fn(() => Promise.resolve(ok(true as const)));
    const onDone = jest.fn();
    await render(<ChangePasswordScreen change={change} onDone={onDone} />);
    await fill('old-pass-123', 'new-pass-123');
    expect(change).toHaveBeenCalledWith('old-pass-123', 'new-pass-123');
    expect(screen.getByText('Your password is changed.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(onDone).toHaveBeenCalled();
  });

  it('D105: a wrong current password says so; nothing changes', async () => {
    const change = jest.fn(() => Promise.resolve(err({ kind: 'bad_credentials' as const })));
    await render(<ChangePasswordScreen change={change} onDone={jest.fn()} />);
    await fill('wrong-pass', 'new-pass-123');
    expect(screen.getByRole('alert')).toHaveTextContent('The current password is not right.');
  });

  it('D105: a too-short or too-long new password says why', async () => {
    const change = jest
      .fn()
      .mockResolvedValueOnce(err({ kind: 'password_short' }))
      .mockResolvedValueOnce(err({ kind: 'password_long' }));
    await render(<ChangePasswordScreen change={change} onDone={jest.fn()} />);
    await fill('old-pass-123', 'short');
    expect(screen.getByRole('alert')).toHaveTextContent('Use at least 8 characters.');
    await userEvent.press(screen.getByRole('button', { name: 'Save new password' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/too long/);
  });
});
