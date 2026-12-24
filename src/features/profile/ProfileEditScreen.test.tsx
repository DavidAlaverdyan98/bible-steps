import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Backend, Profile } from '@/api/backend';
import { memoryKeyValue } from '@/data/keyValue';
import { AVATAR_IDS } from '@/domain/avatars.ts';
import { i18n } from '@/i18n';
import { err, ok } from '@/lib/result';
import { createAccountStore } from '@/state/account';
import { hydrated } from '@/state/testing';
import { Text } from '@/ui/Text';

import { FriendsGateScreen } from './FriendsGateScreen';
import { ProfileEditScreen } from './ProfileEditScreen';
import { refreshProfile } from './refreshProfile';
import { saveProfile } from './saveProfile';

const BASE_PROFILE: Profile = {
  dailyGoal: 10,
  uiLanguage: 'en',
  username: 'David_2026',
  avatarId: 'hills',
  challengePushMuted: false,
  showSupporterBadge: false,
  usernameReset: false,
  consentLearningDataAt: '2027-01-11T09:00:00.000Z',
  termsVersion: '2026-12-09',
  termsAcceptedAt: '2027-01-11T09:00:00.000Z',
  ageConfirmedAt: '2027-01-11T09:00:00.000Z',
};

describe('S18: ProfileEditScreen', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('D19, R37: shows live validation feedback for length, characters, dots, offensive and reserved', async () => {
    const onSave = jest.fn(() => Promise.resolve({ ok: true as const }));
    await render(
      <ProfileEditScreen initialUsername={null} initialAvatarId={null} onSave={onSave} />,
    );

    const input = screen.getByLabelText('Username');
    const saveButton = screen.getByRole('button', { name: 'Save' });
    expect(saveButton).toBeDisabled();

    await fireEvent.changeText(input, 'ab');
    expect(screen.getByText('Use 3 to 20 characters.')).toBeOnTheScreen();
    expect(saveButton).toBeDisabled();

    await fireEvent.changeText(input, 'da vid');
    expect(screen.getByText('Use only English letters, numbers, _ and .')).toBeOnTheScreen();
    expect(saveButton).toBeDisabled();

    await fireEvent.changeText(input, '.david');
    expect(screen.getByText("Can't start, end, or repeat dots.")).toBeOnTheScreen();
    expect(saveButton).toBeDisabled();

    await fireEvent.changeText(input, 'bozi_txa');
    expect(screen.getByText("This username isn't allowed.")).toBeOnTheScreen();
    expect(saveButton).toBeDisabled();

    await fireEvent.changeText(input, 'bible.steps');
    expect(screen.getByText("This username isn't allowed.")).toBeOnTheScreen();
    expect(saveButton).toBeDisabled();

    await fireEvent.changeText(input, 'David_2026');
    expect(screen.getByText('Looks good.')).toBeOnTheScreen();
    expect(saveButton).toBeEnabled();
  });

  it('R26, D74: pre-selects the first avatar, offers all 16, and submits chosen values', async () => {
    const onSave = jest.fn(() => Promise.resolve({ ok: true as const }));
    const onSaved = jest.fn();
    await render(
      <ProfileEditScreen
        initialUsername={null}
        initialAvatarId={null}
        firstTime
        onSave={onSave}
        onSaved={onSaved}
      />,
    );

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(AVATAR_IDS.length);
    expect(screen.getByRole('radio', { name: 'Dove' })).toBeChecked();

    await fireEvent.press(screen.getByRole('radio', { name: 'Mount Ararat' }));
    expect(screen.getByRole('radio', { name: 'Mount Ararat' })).toBeChecked();

    await fireEvent.changeText(screen.getByLabelText('Username'), 'Armen.Am');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith({ username: 'Armen.Am', avatarId: 'hills' });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('D19, D81: displays "not available" for taken and clears it when the user edits the name', async () => {
    const onSave = jest.fn(() => Promise.resolve({ ok: false as const, error: 'taken' as const }));
    await render(
      <ProfileEditScreen initialUsername={null} initialAvatarId={null} onSave={onSave} />,
    );

    const input = screen.getByLabelText('Username');
    await fireEvent.changeText(input, 'Armen');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));

    expect(screen.getByText('That username is not available.')).toBeOnTheScreen();

    await fireEvent.changeText(input, 'Armen_2');
    expect(screen.queryByText('That username is not available.')).toBeNull();
    expect(screen.getByText('Looks good.')).toBeOnTheScreen();
  });

  it('D81: shows "Couldn\'t save, try again." for generic save failures and clears on avatar change', async () => {
    const onSave = jest.fn(() => Promise.resolve({ ok: false as const, error: 'failed' as const }));
    await render(
      <ProfileEditScreen initialUsername="David" initialAvatarId="waves" onSave={onSave} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText("Couldn't save, try again.")).toBeOnTheScreen();
    expect(screen.queryByText('That username is not available.')).toBeNull();

    await fireEvent.press(screen.getByRole('radio', { name: 'Mount Ararat' }));
    expect(screen.queryByText("Couldn't save, try again.")).toBeNull();
  });

  it('shows offline feedback when saving without internet', async () => {
    const onSave = jest.fn(() =>
      Promise.resolve({ ok: false as const, error: 'offline' as const }),
    );
    await render(
      <ProfileEditScreen initialUsername="David" initialAvatarId="waves" onSave={onSave} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText("No connection. Try again when you're online.")).toBeOnTheScreen();
  });
});

describe('saveProfile', () => {
  it('R26, R37: updates cached account profile on success and maps taken/offline/401 refresh', async () => {
    const store = createAccountStore(memoryKeyValue());
    await hydrated(store);
    store.getState().signedIn('user-1', 'a@example.com', 'none');

    let calls = 0;
    const backend: Pick<Backend, 'updateProfile' | 'refreshSession'> = {
      updateProfile: jest.fn(() => {
        calls++;
        if (calls === 1) return Promise.resolve(err({ kind: 'unauthorized' as const }));
        return Promise.resolve(ok(BASE_PROFILE));
      }),
      refreshSession: jest.fn(() => Promise.resolve(ok(true as const))),
    };

    const res = await saveProfile(backend, store, { username: 'David_2026', avatarId: 'hills' });
    expect(res).toEqual({ ok: true });
    expect(backend.refreshSession).toHaveBeenCalledTimes(1);
    expect(store.getState().username).toBe('David_2026');
    expect(store.getState().avatarId).toBe('hills');

    const takenBackend: Pick<Backend, 'updateProfile' | 'refreshSession'> = {
      updateProfile: () =>
        Promise.resolve(err({ kind: 'server', status: 409, code: 'username_taken' })),
      refreshSession: () => Promise.resolve(ok(true as const)),
    };
    expect(
      await saveProfile(takenBackend, store, { username: 'TakenName', avatarId: 'sunrise' }),
    ).toEqual({ ok: false, error: 'taken' });

    const offlineBackend: Pick<Backend, 'updateProfile' | 'refreshSession'> = {
      updateProfile: () => Promise.resolve(err({ kind: 'offline' })),
      refreshSession: () => Promise.resolve(ok(true as const)),
    };
    expect(
      await saveProfile(offlineBackend, store, { username: 'David_2026', avatarId: 'sunrise' }),
    ).toEqual({ ok: false, error: 'offline' });

    // D81: server-side validation codes map to their own errors; every other error maps to 'failed'
    // (never 'taken').
    const validationCases = [
      ['username_not_allowed', 'not_allowed'],
      ['username_length', 'length'],
      ['username_characters', 'characters'],
      ['username_dots', 'dots'],
    ] as const;
    for (const [code, expected] of validationCases) {
      const b: Pick<Backend, 'updateProfile' | 'refreshSession'> = {
        updateProfile: () => Promise.resolve(err({ kind: 'server', status: 400, code })),
        refreshSession: () => Promise.resolve(ok(true as const)),
      };
      expect(await saveProfile(b, store, { username: 'David_2026', avatarId: 'sunrise' })).toEqual({
        ok: false,
        error: expected,
      });
    }

    const otherErrors = [
      { kind: 'server' as const, status: 400, code: 'invalid_request' },
      { kind: 'server' as const, status: 409 },
      { kind: 'server' as const, status: 409, code: 'other_conflict' },
      { kind: 'server' as const, status: 500, code: 'internal' },
      { kind: 'server' as const, status: 403, code: 'consent_required' },
      { kind: 'invalid_reply' as const },
      { kind: 'not_configured' as const },
    ];
    for (const apiErr of otherErrors) {
      const b: Pick<Backend, 'updateProfile' | 'refreshSession'> = {
        updateProfile: () => Promise.resolve(err(apiErr)),
        refreshSession: () => Promise.resolve(ok(true as const)),
      };
      expect(await saveProfile(b, store, { username: 'David_2026', avatarId: 'sunrise' })).toEqual({
        ok: false,
        error: 'failed',
      });
    }

    const unauthBackend: Pick<Backend, 'updateProfile' | 'refreshSession'> = {
      updateProfile: () => Promise.resolve(err({ kind: 'unauthorized' })),
      refreshSession: () => Promise.resolve(err({ kind: 'unauthorized' })),
    };
    expect(
      await saveProfile(unauthBackend, store, { username: 'David_2026', avatarId: 'sunrise' }),
    ).toEqual({ ok: false, error: 'failed' });
  });
});

describe('FriendsGateScreen (Task 4.1 first visit)', () => {
  it('shows S18 the first time a signed-in user without a username opens Friends', async () => {
    const onRefreshProfile = jest.fn(() => Promise.resolve());
    await render(
      <FriendsGateScreen
        signedIn
        username={null}
        avatarId={null}
        onRefreshProfile={onRefreshProfile}
        onSignUp={() => {}}
        onSaveProfile={() => Promise.resolve({ ok: true })}
      >
        <Text>S19</Text>
      </FriendsGateScreen>,
    );
    expect(screen.getByText('Set up your profile')).toBeOnTheScreen();
    expect(onRefreshProfile).toHaveBeenCalledTimes(1);
  });

  it('R34: shows the Friends screen (S19) once the username is set', async () => {
    await render(
      <FriendsGateScreen
        signedIn
        username="David_2026"
        avatarId="hills"
        onSignUp={() => {}}
        onSaveProfile={() => Promise.resolve({ ok: true })}
      >
        <Text>S19</Text>
      </FriendsGateScreen>,
    );
    expect(screen.getByText('S19')).toBeOnTheScreen();
    expect(screen.queryByText('Set up your profile')).toBeNull();
  });

  it('D80: after a rename by David, Friends opens S18 with the note and the new name to change', async () => {
    const onSaveProfile = jest.fn(() => Promise.resolve({ ok: true as const }));
    const view = await render(
      <FriendsGateScreen
        signedIn
        username="user_4821"
        avatarId="hills"
        usernameReset
        onSignUp={() => {}}
        onSaveProfile={onSaveProfile}
      >
        <Text>S19</Text>
      </FriendsGateScreen>,
    );
    expect(screen.queryByText('S19')).toBeNull();
    expect(
      screen.getByText(
        "Your username was changed because it didn't follow our community rules. You can choose a new one.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    const input = screen.getByLabelText('Username');
    expect(input).toHaveDisplayValue('user_4821');

    // The same checks as always: a refused name can't be saved.
    await fireEvent.changeText(input, 'adm1n');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await fireEvent.changeText(input, 'Kind.Name');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onSaveProfile).toHaveBeenCalledWith({ username: 'Kind.Name', avatarId: 'hills' });

    // The server's reply turns the notice off: Friends opens.
    await view.rerender(
      <FriendsGateScreen
        signedIn
        username="Kind.Name"
        avatarId="hills"
        usernameReset={false}
        onSignUp={() => {}}
        onSaveProfile={onSaveProfile}
      >
        <Text>S19</Text>
      </FriendsGateScreen>,
    );
    expect(screen.getByText('S19')).toBeOnTheScreen();
  });

  it('D80: Profile shows the note only when asked to', async () => {
    const onSave = jest.fn(() => Promise.resolve({ ok: true as const }));
    const note = i18n.t('profile.renamedNotice');
    const view = await render(
      <ProfileEditScreen
        initialUsername="user_4821"
        initialAvatarId="hills"
        notice={note}
        onSave={onSave}
      />,
    );
    expect(screen.getByText(note)).toBeOnTheScreen();
    await view.rerender(
      <ProfileEditScreen initialUsername="user_4821" initialAvatarId="hills" onSave={onSave} />,
    );
    expect(screen.queryByText(note)).toBeNull();
  });

  it('D80: refreshing the profile picks up a rename, and offline keeps what is cached', async () => {
    const store = createAccountStore(memoryKeyValue());
    await hydrated(store);
    store.getState().signedIn('user-1', 'a@example.com', 'none');
    store.getState().setProfile({ ...BASE_PROFILE, username: 'Old_Name' });

    const renamed = { ...BASE_PROFILE, username: 'user_4821', usernameReset: true };
    await refreshProfile({ readProfile: () => Promise.resolve(ok(renamed)) }, store);
    expect([store.getState().username, store.getState().usernameReset]).toEqual([
      'user_4821',
      true,
    ]);

    await refreshProfile({ readProfile: () => Promise.resolve(err({ kind: 'offline' })) }, store);
    expect([store.getState().username, store.getState().usernameReset]).toEqual([
      'user_4821',
      true,
    ]);
  });

  it('prompts signed-out visitors to sign in', async () => {
    const onSignUp = jest.fn();
    await render(
      <FriendsGateScreen
        signedIn={false}
        username={null}
        avatarId={null}
        onSignUp={onSignUp}
        onSaveProfile={() => Promise.resolve({ ok: true })}
      >
        <Text>S19</Text>
      </FriendsGateScreen>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(onSignUp).toHaveBeenCalledTimes(1);
  });
});
