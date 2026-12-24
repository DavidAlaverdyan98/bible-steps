import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as RN from 'react-native';
import { Share } from 'react-native';

import type { Friend, FriendRequest } from '@/api/friendsApi';
import { fakeFriendsApi } from '@/api/testingFriends';
import { memoryKeyValue } from '@/data/keyValue';
import { i18n } from '@/i18n';
import { moments } from '@/lib/moments';
import { ok } from '@/lib/result';

import { AddFriendScreen } from './AddFriendScreen';
import { BlockedUsersScreen } from './BlockedUsersScreen';
import { FriendProfileScreen } from './FriendProfileScreen';
import { loadFriends, useFriends } from './friendsFlow';
import { FriendsScreen } from './FriendsScreen';
import { InviteLandingScreen } from './InviteLandingScreen';

const refresh = () => Promise.resolve(ok(true as const));
const HAYK: Friend = {
  userId: 'f-hayk',
  username: 'hayk_s',
  avatarId: 'hills',
  streak: 12,
  courseIds: [],
  supporter: false,
};
const ANNA: FriendRequest = {
  userId: 'r-anna',
  username: 'anna.m',
  avatarId: null,
  direction: 'incoming',
};
const ARAM: FriendRequest = {
  userId: 'r-aram',
  username: 'aram',
  avatarId: null,
  direction: 'outgoing',
};

beforeEach(async () => {
  await i18n.changeLanguage('en');
  useFriends.getState().clear();
});

describe('S19 Friends', () => {
  async function show(seed: Parameters<typeof fakeFriendsApi>[0]) {
    const fake = fakeFriendsApi(seed);
    const deps = { api: fake.api, refresh };
    const onReload = () => loadFriends(deps);
    await onReload();
    const onOpenFriend = jest.fn();
    const onAddFriend = jest.fn();
    await render(
      <FriendsScreen
        deps={deps}
        onReload={onReload}
        onAddFriend={onAddFriend}
        onOpenFriend={onOpenFriend}
      />,
    );
    return { fake, onOpenFriend, onAddFriend };
  }

  it.each([
    [320, 1],
    [360, 2],
  ])(
    'D28: Armenian actions have their own width at %i dp and scale %i',
    async (width, fontScale) => {
      const spy = jest
        .spyOn(RN, 'useWindowDimensions')
        .mockReturnValue({ width, height: 640, fontScale, scale: 2 });
      try {
        await i18n.changeLanguage('hy');
        const username = 'a'.repeat(20);
        await show({ requests: [{ ...ANNA, username }] });
        expect(screen.getByText(username)).toBeOnTheScreen();
        for (const action of ['acceptLabel', 'declineLabel'] as const) {
          expect(
            screen.getByRole('button', { name: i18n.t(`friends.${action}`, { username }) }),
          ).toHaveStyle({ alignSelf: 'stretch' });
        }
      } finally {
        spy.mockRestore();
      }
    },
  );

  it('R34, R35: requests first, then friends with their streak; a friend opens their profile', async () => {
    const { onOpenFriend } = await show({ friends: [HAYK], requests: [ANNA, ARAM] });
    expect(screen.getByRole('header', { name: 'Requests' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Your friends' })).toBeOnTheScreen();
    expect(screen.getByText('Waiting for them to accept')).toBeOnTheScreen();
    const friend = screen.getByRole('button', { name: /^hayk_s, 12 day streak/ });
    await fireEvent.press(friend);
    expect(onOpenFriend).toHaveBeenCalledWith('f-hayk');
  });

  it('R34: accepting a request makes a friend; cancelling an outgoing one sends cancel', async () => {
    const friend = jest.spyOn(moments, 'friend');
    const { fake } = await show({ requests: [ANNA, ARAM] });
    await fireEvent.press(screen.getByRole('button', { name: 'Accept the request from anna.m' }));
    await waitFor(() => expect(screen.getByText('anna.m')).toBeOnTheScreen());
    expect(fake.calls).toContainEqual({ method: 'accept_request', args: ['r-anna'] });
    expect(screen.queryByRole('button', { name: /Accept the request/ })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel your request to aram' }));
    await waitFor(() => expect(screen.queryByText('aram')).toBeNull());
    expect(fake.calls).toContainEqual({ method: 'cancel_request', args: ['r-aram'] });
    expect(friend).toHaveBeenCalledTimes(1);
    friend.mockRestore();
  });

  it('R34: with no one yet, the empty state explains invites and offers Add friend', async () => {
    const { onAddFriend } = await show({});
    expect(screen.getByText(/Send an invite link to start/)).toBeOnTheScreen();
    await fireEvent.press(screen.getAllByRole('button', { name: 'Add friend' })[0]!);
    expect(onAddFriend).toHaveBeenCalled();
  });

  it('offline: says so and offers Try again', async () => {
    const fake = fakeFriendsApi({ friends: [HAYK] });
    fake.failures.push({ kind: 'offline' });
    const deps = { api: fake.api, refresh };
    await loadFriends(deps);
    await render(
      <FriendsScreen
        deps={deps}
        onReload={() => loadFriends(deps)}
        onAddFriend={() => {}}
        onOpenFriend={() => {}}
      />,
    );
    expect(screen.getByText(/Couldn’t load your friends/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('hayk_s')).toBeOnTheScreen());
  });
});

describe('S20 Add friend', () => {
  function setup(seed: Parameters<typeof fakeFriendsApi>[0] = {}) {
    const fake = fakeFriendsApi(seed);
    const deps = {
      api: fake.api,
      refresh,
      kv: memoryKeyValue(),
      userId: 'me',
      now: () => new Date('2027-01-11T09:00:00.000Z'),
    };
    return { fake, deps };
  }

  it('D20, D77: shares https://<domain>/i/<code> through the system share sheet, and as a QR code', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const { fake, deps } = setup();
    await render(<AddFriendScreen deps={deps} domain="biblesteps.example" onBack={() => {}} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Share invite link' }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0]?.[0]).toEqual({
      message:
        'Learn the Bible with me on Bible Steps: https://biblesteps.example/i/code1AbCdEfGhIjKlMnOp',
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Show QR code' }));
    expect(screen.getByRole('image', { name: 'QR code of your invite link' })).toBeOnTheScreen();
    // The same invite: made once.
    expect(fake.calls.filter((c) => c.method === 'createInvite')).toHaveLength(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Make a new link' }));
    await waitFor(() =>
      expect(screen.getByText('New link ready. The old one no longer works.')).toBeOnTheScreen(),
    );
    expect(fake.calls.map((c) => c.method)).toEqual([
      'createInvite',
      'revokeInvite',
      'createInvite',
    ]);
    share.mockRestore();
  });

  it('R34: finds an exact username and sends a request; anything else is "not found"', async () => {
    const { fake, deps } = setup({
      users: [{ userId: 'u-maria', username: 'mariam.k', avatarId: null }],
    });
    await render(<AddFriendScreen deps={deps} domain="biblesteps.example" onBack={() => {}} />);
    const input = screen.getByLabelText('Username');

    await fireEvent.changeText(input, 'mariam');
    await fireEvent.press(screen.getByRole('button', { name: 'Find' }));
    await waitFor(() =>
      expect(screen.getByText('No one has that exact username.')).toBeOnTheScreen(),
    );

    await fireEvent.changeText(input, 'Mariam.K');
    await fireEvent.press(screen.getByRole('button', { name: 'Find' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Send friend request' }));
    await waitFor(() =>
      expect(
        screen.getByText('Request sent. You’ll be friends when they accept.'),
      ).toBeOnTheScreen(),
    );
    expect(fake.calls).toContainEqual({ method: 'sendRequest', args: ['u-maria'] });
  });

  it('D76: too many searches gives a calm "wait a little"', async () => {
    const { fake, deps } = setup();
    fake.failures.push({ kind: 'server', status: 429, code: 'rate_limited' });
    await render(<AddFriendScreen deps={deps} domain="biblesteps.example" onBack={() => {}} />);
    await fireEvent.changeText(screen.getByLabelText('Username'), 'someone');
    await fireEvent.press(screen.getByRole('button', { name: 'Find' }));
    await waitFor(() => expect(screen.getByText(/Please wait a little/)).toBeOnTheScreen());
  });
});

describe('S21 Friend profile', () => {
  function setup() {
    const fake = fakeFriendsApi({ friends: [HAYK] });
    const onGone = jest.fn();
    return { fake, onGone, deps: { api: fake.api, refresh } };
  }

  it('R35: shows only what a friend shares; no way to send messages', async () => {
    const { deps } = setup();
    await render(
      <FriendProfileScreen friend={HAYK} deps={deps} onBack={() => {}} onGone={() => {}} />,
    );
    expect(screen.getByText('hayk_s')).toBeOnTheScreen();
    expect(screen.getByLabelText('Streak: 12 days')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /message/i })).toBeNull();
  });

  it('R36: Remove friend asks first, then removes', async () => {
    const { fake, deps, onGone } = setup();
    await render(
      <FriendProfileScreen friend={HAYK} deps={deps} onBack={() => {}} onGone={onGone} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Remove friend' }));
    expect(screen.getByText('Remove hayk_s from your friends?')).toBeOnTheScreen();
    expect(fake.calls).toEqual([]);
    const buttons = screen.getAllByRole('button', { name: 'Remove friend' });
    await fireEvent.press(buttons[buttons.length - 1]!);
    await waitFor(() => expect(onGone).toHaveBeenCalled());
    expect(fake.calls).toEqual([{ method: 'remove_friend', args: ['f-hayk'] }]);
  });

  it('R36: Block asks first and explains, then blocks', async () => {
    const { fake, deps, onGone } = setup();
    await render(
      <FriendProfileScreen friend={HAYK} deps={deps} onBack={() => {}} onGone={onGone} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Block' }));
    expect(
      screen.getByText(/they can’t find you, invite you or send you requests/),
    ).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button', { name: 'Block' });
    await fireEvent.press(buttons[buttons.length - 1]!);
    await waitFor(() => expect(onGone).toHaveBeenCalled());
    expect(fake.calls).toEqual([{ method: 'block', args: ['f-hayk'] }]);
  });

  it('R36: Report needs a reason from the fixed list; the note is optional', async () => {
    const { fake, deps } = setup();
    await render(
      <FriendProfileScreen friend={HAYK} deps={deps} onBack={() => {}} onGone={() => {}} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Report' }));
    const send = screen.getByRole('button', { name: 'Send report' });
    expect(send).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: 'Offensive username' }));
    await fireEvent.changeText(screen.getByLabelText('More details (optional)'), '  rude name ');
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await waitFor(() =>
      expect(screen.getByText('Thank you. We’ll look at your report.')).toBeOnTheScreen(),
    );
    expect(fake.calls).toEqual([
      { method: 'report', args: ['f-hayk', 'offensive_username', '  rude name '] },
    ]);
  });

  it('R36: a person who is no longer a friend shows a calm message', async () => {
    const { deps } = setup();
    await render(
      <FriendProfileScreen friend={null} deps={deps} onBack={() => {}} onGone={() => {}} />,
    );
    expect(screen.getByText('This person is no longer in your friends.')).toBeOnTheScreen();
  });
});

describe('S22 Invite landing', () => {
  const noop = () => {};

  it('D20: signed in, shows who invited you and sends a request they still accept', async () => {
    const fake = fakeFriendsApi();
    await render(
      <InviteLandingScreen
        code="abc123"
        deps={{ api: fake.api, refresh }}
        onSignUp={noop}
        onSignIn={noop}
        onToFriends={noop}
        onLater={noop}
      />,
    );
    expect(
      await screen.findByText('anna.m invited you to learn the Bible together.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Send friend request' }));
    await waitFor(() => expect(screen.getByText(/When anna.m accepts/)).toBeOnTheScreen());
    expect(fake.calls.map((c) => c.method)).toEqual(['previewInvite', 'openInvite']);
  });

  it('D77: signed out, no call is made; sign-up comes first', async () => {
    const onSignUp = jest.fn();
    await render(
      <InviteLandingScreen
        code="abc123"
        deps={null}
        onSignUp={onSignUp}
        onSignIn={noop}
        onToFriends={noop}
        onLater={noop}
      />,
    );
    expect(screen.getByText(/A friend invited you/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Sign up' }));
    expect(onSignUp).toHaveBeenCalled();
  });

  it('D76: an expired, used-up, revoked or blocked invite looks the same', async () => {
    const fake = fakeFriendsApi({ inviter: null });
    await render(
      <InviteLandingScreen
        code="abc123"
        deps={{ api: fake.api, refresh }}
        onSignUp={noop}
        onSignIn={noop}
        onToFriends={noop}
        onLater={noop}
      />,
    );
    expect(await screen.findByText(/expired or no longer works/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Send friend request' })).toBeNull();
  });

  it('D77: a malformed code is refused without asking the server', async () => {
    await render(
      <InviteLandingScreen
        code={null}
        deps={null}
        onSignUp={noop}
        onSignIn={noop}
        onToFriends={noop}
        onLater={noop}
      />,
    );
    expect(screen.getByText(/expired or no longer works/)).toBeOnTheScreen();
  });
});

describe('Me → Blocked users', () => {
  it('R36: lists only the people you blocked, and unblocks', async () => {
    const fake = fakeFriendsApi({
      blocked: [{ userId: 'b-1', username: 'spam_bot', avatarId: null }],
    });
    await render(<BlockedUsersScreen deps={{ api: fake.api, refresh }} onBack={() => {}} />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Unblock spam_bot' }));
    await waitFor(() => expect(screen.getByText('You haven’t blocked anyone.')).toBeOnTheScreen());
    expect(fake.calls).toContainEqual({ method: 'unblock', args: ['b-1'] });
  });
});
