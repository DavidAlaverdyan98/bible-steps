import { render, screen } from '@testing-library/react-native';

import { ChallengeMemberSchema } from '@/api/challengesApi';
import { FriendRowSchema } from '@/api/friendsApi';
import { useSupportFlagOverride } from '@/features/support/useSupport';
import { i18n } from '@/i18n';

import { PersonRow } from './PersonRow';

const row = {
  friend_id: 'f1',
  username: 'hayk_s',
  avatar_id: null,
  current_streak: 3,
  active_course_ids: [],
};
const member = {
  userId: 'u1',
  username: 'hayk_s',
  avatarId: null,
  points: 2,
  status: 'joined',
  isMe: false,
};

describe('supporter badge for others (D92)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });
  afterEach(() => useSupportFlagOverride.setState({ override: null, storeOverride: null }));

  it('D92: a server older than the badge sends no supporter field: no badge', () => {
    expect(FriendRowSchema.parse(row).supporter).toBe(false);
    expect(ChallengeMemberSchema.parse(member).supporter).toBe(false);
  });

  it('D92: the new server says yes or no, and nothing else about support', () => {
    expect(FriendRowSchema.parse({ ...row, supporter: true }).supporter).toBe(true);
    expect(ChallengeMemberSchema.parse({ ...member, supporter: true }).supporter).toBe(true);
    expect(Object.keys(FriendRowSchema.parse({ ...row, supporter: true })).sort()).toEqual([
      'avatarId',
      'courseIds',
      'streak',
      'supporter',
      'userId',
      'username',
    ]);
  });

  it('D92: the badge shows next to the name when the server says so', async () => {
    useSupportFlagOverride.setState({ override: true });
    await render(
      <PersonRow
        username="hayk_s"
        avatarId={null}
        supporter
        onPress={{ action: () => undefined, label: 'hayk_s, 3 days' }}
      />,
    );
    expect(screen.getByRole('button', { name: 'hayk_s, 3 days, Supporter' })).toBeTruthy();
  });

  it('D92: no badge when the server says no', async () => {
    useSupportFlagOverride.setState({ override: true });
    await render(<PersonRow username="hayk_s" avatarId={null} supporter={false} />);
    expect(screen.queryByLabelText('Supporter')).toBeNull();
  });

  it('D92: with support off, no badge even if the server says yes', async () => {
    useSupportFlagOverride.setState({ override: false });
    await render(<PersonRow username="hayk_s" avatarId={null} supporter />);
    expect(screen.queryByLabelText('Supporter')).toBeNull();
  });
});
