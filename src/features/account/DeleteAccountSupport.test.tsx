import { fireEvent, render, screen } from '@testing-library/react-native';

import { i18n } from '@/i18n';
import { ok } from '@/lib/result';

import { DeleteAccount } from './DeleteAccount';

jest.setTimeout(15_000);

describe('deleting the account while supporting (D92)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('D92: a plan that will renew: the warning and the store link; deleting still works', async () => {
    const onCancel = jest.fn();
    const deleteAccount = jest.fn(() => Promise.resolve(ok(true as const)));
    await render(
      <DeleteAccount
        deleteAccount={deleteAccount}
        onDeleted={jest.fn()}
        renewingSupport={{ storeName: 'Google Play', onCancel }}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(
      screen.getByText(
        'Deleting your account doesn’t stop your monthly support: it keeps renewing in Google Play until you cancel it there.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel in Google Play' }));
    expect(onCancel).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });

  it('D92: without a renewing plan there is no warning', async () => {
    await render(
      <DeleteAccount
        deleteAccount={() => Promise.resolve(ok(true as const))}
        onDeleted={jest.fn()}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(screen.queryByText(/doesn’t stop your monthly support/)).toBeNull();
  });

  it('D108: a renewing Bible Heroes plan: its own warning and store link, beside Support; deleting still works', async () => {
    const onCancel = jest.fn();
    const onManage = jest.fn();
    await render(
      <DeleteAccount
        deleteAccount={() => Promise.resolve(ok(true as const))}
        onDeleted={jest.fn()}
        renewingSupport={{ storeName: 'Google Play', onCancel }}
        renewingHeroes={{ storeName: 'the App Store', onManage }}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(
      screen.getByText(
        'Deleting your account doesn’t cancel Bible Heroes: it keeps renewing in the App Store until you cancel it there.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Manage in the App Store' }));
    expect(onManage).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Cancel in Google Play' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });
});
