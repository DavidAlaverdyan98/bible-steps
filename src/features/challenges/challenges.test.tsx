import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import type { Friend } from '@/api/friendsApi';
import { fakeChallengesApi, NOW, summary } from '@/api/testingChallenges';
import { fakeFriendsApi } from '@/api/testingFriends';
import { i18n } from '@/i18n';
import { ok } from '@/lib/result';

import { ChallengeScreen } from './ChallengeScreen';
import { ChallengesSection } from './ChallengesSection';
import { useChallenges } from './challengesFlow';
import { NewChallengeScreen } from './NewChallengeScreen';

const refresh = () => Promise.resolve(ok(true as const));
const friend = (n: number): Friend => ({
  userId: `f-${n}`,
  username: `friend_${n}`,
  avatarId: null,
  streak: 0,
  courseIds: [],
  supporter: false,
});

beforeEach(async () => {
  await i18n.changeLanguage('en');
  useChallenges.getState().clear();
});

describe('S23 Challenge', () => {
  async function show(challenge = summary(), friends: Friend[] = []) {
    const fake = fakeChallengesApi([challenge]);
    const friendsFake = fakeFriendsApi();
    const onGone = jest.fn();
    const onReload = jest.fn();
    await render(
      <ChallengeScreen
        challenge={challenge}
        now={NOW}
        deps={{ api: fake.api, refresh }}
        friendsDeps={{ api: friendsFake.api, refresh }}
        friends={friends}
        onBack={jest.fn()}
        onGone={onGone}
        onReload={onReload}
      />,
    );
    return { fake, friendsFake, onGone, onReload };
  }

  it('R38: the target, days left and the shared bar', async () => {
    await show();
    expect(screen.getByRole('header', { name: '30 lessons together' })).toBeOnTheScreen();
    expect(screen.getByText('3 days left · started by you')).toBeOnTheScreen();
    expect(screen.getByLabelText('Together: 18 of 30')).toBeOnTheScreen();
    expect(screen.getByRole('progressbar')).toBeOnTheScreen();
    expect(screen.getByText('Everyone’s lessons and Practice sessions count')).toBeOnTheScreen();
  });

  it('D38: members in join order with their own small number, never ranked by points', async () => {
    await show();
    const names = screen.getAllByText(/^(you|hayk_s|mariam\.k)$/).map((n) => n.props.children);
    // hayk_s has the most points and still sits where he joined.
    expect(names).toEqual(['you', 'hayk_s', 'mariam.k']);
    expect(screen.getByLabelText('hayk_s, added 8')).toBeOnTheScreen();
    expect(screen.queryByText(/top|first place|behind/i)).toBeNull();
  });

  it('D78: Block and Report on a co-member, from the challenge screen', async () => {
    const { friendsFake, onReload } = await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Options for mariam.k' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Report' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Spam' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
    await waitFor(() =>
      expect(friendsFake.calls).toContainEqual({
        method: 'report',
        args: ['u-mariam', 'spam', ''],
      }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Options for hayk_s' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Block' }));
    const sheet = screen.getByRole('header', { name: 'Block hayk_s?' });
    expect(sheet).toBeOnTheScreen();
    const blockButtons = screen.getAllByRole('button', { name: 'Block' });
    await fireEvent.press(blockButtons[blockButtons.length - 1]!);
    await waitFor(() => expect(onReload).toHaveBeenCalled());
    expect(friendsFake.calls).toContainEqual({ method: 'block', args: ['u-hayk'] });
    // No options on my own row.
    expect(screen.queryByRole('button', { name: 'Options for me_user' })).toBeNull();
  });

  it('D78: an invitation shows who is in, then Join or Decline (asked first: it is final)', async () => {
    const invited = summary({
      myStatus: 'invited',
      myJoinedAt: null,
      createdByMe: false,
      creator: { username: 'hayk_s', avatarId: null },
    });
    const { fake, onGone } = await show(invited);
    expect(screen.getByText('hayk_s invited you')).toBeOnTheScreen();
    expect(screen.getByText('Already in: hayk_s, mariam.k')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Leave challenge' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
    await waitFor(() => expect(fake.calls).toContainEqual({ method: 'join', args: ['ch-1'] }));
    await fireEvent.press(screen.getByRole('button', { name: 'Decline' }));
    expect(
      screen.getByText(
        'You won’t be asked to join this challenge again. You can still start your own any time.',
      ),
    ).toBeOnTheScreen();
    const declines = screen.getAllByRole('button', { name: 'Decline' });
    await fireEvent.press(declines[declines.length - 1]!);
    await waitFor(() => expect(onGone).toHaveBeenCalled());
    expect(fake.calls).toContainEqual({ method: 'leave', args: ['ch-1'] });
  });

  it('D78: leaving asks first and says the points stay', async () => {
    const { fake, onGone } = await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Leave challenge' }));
    expect(
      screen.getByText('What you added stays in the group’s total. You can’t join this one again.'),
    ).toBeOnTheScreen();
    const buttons = screen.getAllByRole('button', { name: 'Leave challenge' });
    await fireEvent.press(buttons[buttons.length - 1]!);
    await waitFor(() => expect(onGone).toHaveBeenCalled());
    expect(fake.calls).toContainEqual({ method: 'leave', args: ['ch-1'] });
  });

  it('D78: a long invitation list renders a window of people and keeps Cancel available', async () => {
    await show(
      summary(),
      Array.from({ length: 80 }, (_, index) => friend(index + 10)),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Invite a friend' }));
    expect(screen.getByRole('button', { name: 'Invite friend_10' })).toBeOnTheScreen();
    expect(screen.getAllByRole('button', { name: /Invite friend_/ }).length).toBeLessThan(80);
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Invite friend_10' })).toBeNull();
  });

  it('D78: the creator invites a friend who is not in yet (omitting friends who declined or left)', async () => {
    const hayk = { ...friend(1), userId: 'u-hayk', username: 'hayk_s' };
    const declined = { ...friend(3), userId: 'f-declined', username: 'ani_left' };
    const { fake } = await show(summary({ leftUserIds: ['f-declined'] }), [
      hayk,
      friend(2),
      declined,
    ]);
    await fireEvent.press(screen.getByRole('button', { name: 'Invite a friend' }));
    expect(screen.queryByRole('button', { name: 'Invite hayk_s' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Invite ani_left' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Invite friend_2' }));
    await waitFor(() =>
      expect(fake.calls).toContainEqual({ method: 'invite', args: ['ch-1', 'f-2'] }),
    );
  });

  it('D38: the end summary speaks about the group, calmly', async () => {
    const ended = { endsAt: '2027-01-20T10:00:00.000Z', startsAt: '2027-01-13T10:00:00.000Z' };
    await render(
      <ChallengeScreen
        challenge={summary({ ...ended, total: 34, status: 'completed' })}
        now={NOW}
        deps={{ api: fakeChallengesApi().api, refresh }}
        friendsDeps={null}
        friends={[]}
        onBack={jest.fn()}
        onGone={jest.fn()}
        onReload={jest.fn()}
      />,
    );
    expect(
      screen.getByText('Together you finished 34. Thank you for learning together.'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/The week is over/)).toBeOnTheScreen();
  });

  it('D38: an end below the target is still said kindly', async () => {
    const ended = { endsAt: '2027-01-20T10:00:00.000Z', startsAt: '2027-01-13T10:00:00.000Z' };
    await render(
      <ChallengeScreen
        challenge={summary({ ...ended, total: 12 })}
        now={NOW}
        deps={{ api: fakeChallengesApi().api, refresh }}
        friendsDeps={null}
        friends={[]}
        onBack={jest.fn()}
        onGone={jest.fn()}
        onReload={jest.fn()}
      />,
    );
    expect(screen.getByText('Together you finished 12. Every lesson counts.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Invite a friend' })).toBeNull();
  });

  it('R38: in Armenian too', async () => {
    await i18n.changeLanguage('hy');
    await show();
    expect(screen.getByRole('header', { name: '30 դաս միասին' })).toBeOnTheScreen();
    expect(screen.getByText('Մնաց 3 օր · սկսել եք Դուք')).toBeOnTheScreen();
  });
});

describe('S24 New challenge', () => {
  async function show(friends: Friend[]) {
    const fake = fakeChallengesApi();
    const onCreated = jest.fn();
    await render(
      <NewChallengeScreen
        friends={friends}
        deps={{ api: fake.api, refresh }}
        onBack={jest.fn()}
        onAddFriend={jest.fn()}
        onCreated={onCreated}
      />,
    );
    return { fake, onCreated };
  }

  it('R38, D21: pick 1–4 friends and a target; 7 days, everyone counts', async () => {
    const { fake, onCreated } = await show([1, 2, 3, 4, 5].map(friend));
    expect(
      screen.getByText('7 days. Everyone’s lessons and Practice sessions count.'),
    ).toBeOnTheScreen();
    const start = screen.getByRole('button', { name: 'Start challenge' });
    expect(start).toBeDisabled();
    for (const n of [1, 2, 3, 4, 5]) {
      await fireEvent.press(screen.getByRole('checkbox', { name: `friend_${n}` }));
    }
    expect(screen.getByText('You can pick up to 4 friends.')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'friend_5' })).not.toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: '50 lessons' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start challenge' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(fake.calls).toContainEqual({
      method: 'create',
      args: [50, ['f-1', 'f-2', 'f-3', 'f-4']],
    });
  });

  it('D78: a refusal is said calmly', async () => {
    const { fake } = await show([friend(1)]);
    fake.failures.push({ kind: 'server', status: 409, code: 'too_many_challenges' });
    await fireEvent.press(screen.getByRole('checkbox', { name: 'friend_1' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start challenge' }));
    expect(
      await screen.findByText('You’re already in 3 challenges. A new one can start when one ends.'),
    ).toBeOnTheScreen();
  });

  it('R38: without friends it points to Add friend', async () => {
    await show([]);
    expect(
      screen.getByText('Add a friend first, then start a challenge together.'),
    ).toBeOnTheScreen();
  });
});

describe('S19 Challenges section', () => {
  it('D78: invitations first, then my challenges with the shared progress', async () => {
    const onOpen = jest.fn();
    const mine = summary({ id: 'mine' });
    const invite = summary({
      id: 'inv',
      target: 10,
      myStatus: 'invited',
      myJoinedAt: null,
      creator: { username: 'anna.m', avatarId: null },
    });
    await render(
      <ChallengesSection
        challenges={[mine, invite]}
        now={NOW}
        hasFriends
        onOpen={onOpen}
        onNew={jest.fn()}
      />,
    );
    const cards = screen.getAllByRole('button', { name: /Open the challenge/ });
    expect(cards[0]).toHaveAccessibleName(
      '10 lessons together, anna.m invited you, Open the challenge',
    );
    expect(within(cards[1]!).getByText('18 of 30 · 3 days left')).toBeOnTheScreen();
    await fireEvent.press(cards[0]!);
    expect(onOpen).toHaveBeenCalledWith('inv');
    expect(screen.getByRole('button', { name: 'Start a challenge' })).toBeOnTheScreen();
  });
});
