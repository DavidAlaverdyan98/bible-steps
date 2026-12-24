import { summary } from '@/api/testingChallenges';
import { useChallenges } from '@/features/challenges/challengesFlow';
import { moments } from '@/lib/moments';
import { useAccount } from '@/state/account';

import { useFriends } from './friendsFlow';
import { followSocialSounds } from './socialSounds';

describe('social sound cues', () => {
  const challenges = () => useChallenges.getState();
  const friends = () => useFriends.getState();
  let stop: () => void;
  beforeEach(() => {
    challenges().clear();
    friends().clear();
    useAccount.setState({ challengePushMuted: false });
    jest.spyOn(moments, 'friend');
    jest.spyOn(moments, 'challengeDone');
    stop = followSocialSounds();
  });
  afterEach(() => {
    stop();
    jest.restoreAllMocks();
  });

  it('R34, D91: an outgoing request becoming a friendship sounds once', () => {
    const person = { userId: 'u', username: 'test', avatarId: null };
    const friend = { ...person, courseIds: [], streak: 0, supporter: false };
    friends().loaded([], [{ ...person, direction: 'outgoing' }]);
    friends().loaded([friend], []);
    friends().loaded([friend], []);
    expect(moments.friend).toHaveBeenCalledTimes(1);
  });

  it('R38, R39, D91: a joining friend and a confirmed finish each sound once', () => {
    const initial = summary();
    challenges().loaded([{ ...initial, members: initial.members.slice(0, 2) }]);
    expect(moments.friend).not.toHaveBeenCalled();
    challenges().loaded([initial]);
    challenges().loaded([summary({ total: 30 })]);
    expect(moments.friend).toHaveBeenCalledTimes(1);
    expect(moments.challengeDone).not.toHaveBeenCalled();
    const done = summary({ status: 'completed', total: 30 });
    challenges().loaded([done]);
    challenges().loaded([done]);
    challenges().clear();
    challenges().loaded([done]);
    expect(moments.challengeDone).toHaveBeenCalledTimes(1);
  });

  it('D79, D91: no chime for my own join, a muted challenge or a stale reply', () => {
    challenges().loaded([summary({ myStatus: 'invited' })]);
    challenges().put(summary());
    challenges().loaded([summary({ status: 'completed' })], 0);
    useAccount.setState({ challengePushMuted: true });
    challenges().loaded([summary({ status: 'completed' })]);
    expect(moments.friend).not.toHaveBeenCalled();
    expect(moments.challengeDone).not.toHaveBeenCalled();
  });
});
