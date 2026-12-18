import { fireEvent, render, screen } from '@testing-library/react-native';

import { useAccount, SIGNED_OUT } from '@/state/account';

import { ProfileEditScreen } from './ProfileEditScreen';

afterEach(() => {
  useAccount.setState(SIGNED_OUT);
});

it('R26, R37: the suggestion stays editable and local until Save, even after a collision', async () => {
  useAccount.getState().signedIn('user-1', 'An..Na+@example.org', 'none');
  const onSave = jest.fn(async () => ({ ok: false as const, error: 'taken' as const }));
  await render(
    <ProfileEditScreen initialUsername={null} initialAvatarId={null} firstTime onSave={onSave} />,
  );
  const name = screen.getByLabelText('Username');
  expect(name).toHaveDisplayValue('An.Na');
  expect(onSave).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(onSave).toHaveBeenCalledWith({ username: 'An.Na', avatarId: 'sunrise' });
  expect(name).toHaveDisplayValue(/^An\.Na\d{3}$/);
  expect(screen.getByText(/That username is not available/)).toBeOnTheScreen();
  expect(onSave).toHaveBeenCalledTimes(1);
  await fireEvent.changeText(name, 'MyChoice');
  await fireEvent.press(screen.getByRole('radio', { name: 'Mount Ararat' }));
  expect(name).toHaveDisplayValue('MyChoice');
  expect(useAccount.getState().username).toBeNull();
  expect(onSave).toHaveBeenCalledTimes(1);
});

it('D74: a saved username takes priority over the email when editing', async () => {
  useAccount.getState().signedIn('user-1', 'different@example.org', 'none');
  await render(
    <ProfileEditScreen initialUsername="Chosen" initialAvatarId="star" onSave={jest.fn()} />,
  );
  expect(screen.getByLabelText('Username')).toHaveDisplayValue('Chosen');
});
