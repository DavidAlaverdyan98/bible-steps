import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { BlockedUser } from '@/api/friendsApi';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { withSession, type FriendsDeps, type FriendsError } from './friendsFlow';
import { PersonRow } from './PersonRow';

export type BlockedUsersScreenProps = { deps: FriendsDeps; onBack: () => void };

/** Me → Blocked users (R36): only the people you blocked, each with Unblock. */
export function BlockedUsersScreen({ deps, onBack }: BlockedUsersScreenProps) {
  const { t } = useTranslation();
  const [users, setUsers] = useState<BlockedUser[] | null>(null);
  const [error, setError] = useState<FriendsError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);

  // Loads the list when the screen opens, and again after "Try again".
  useEffect(() => {
    let live = true;
    void withSession(() => deps.api.blocked(), deps.refresh).then((reply) => {
      if (!live) return;
      if (reply.ok) setUsers(reply.value);
      else setError(reply.error);
    });
    return () => {
      live = false;
    };
  }, [deps, attempt]);

  const retry = () => {
    setError(null);
    setAttempt((n) => n + 1);
  };

  const unblock = async (user: BlockedUser) => {
    setBusy(user.userId);
    setError(null);
    const reply = await withSession(() => deps.api.act('unblock', user.userId), deps.refresh);
    if (reply.ok) setUsers((list) => (list ?? []).filter((u) => u.userId !== user.userId));
    else setError(reply.error);
    setBusy(null);
  };

  return (
    <Screen scroll>
      <IconButton icon="arrow-back" label={t('friends.add.back')} onPress={onBack} />
      <Text variant="title">{t('friends.blocked.title')}</Text>
      {error ? (
        <>
          <Text color="errorText" accessibilityLiveRegion="polite">
            {t(`friends.errors.${error}`)}
          </Text>
          {users === null ? (
            <Button label={t('friends.retry')} variant="secondary" onPress={retry} />
          ) : null}
        </>
      ) : null}
      {users === null && !error ? <Text color="textMuted">{t('common.loading')}</Text> : null}
      {users?.length === 0 ? <EmptyState line={t('friends.blocked.empty')} /> : null}
      {users?.map((u) => (
        <PersonRow
          key={u.userId}
          username={u.username}
          avatarId={u.avatarId}
          trailing={
            <Button
              label={t('friends.blocked.unblock')}
              spokenLabel={t('friends.blocked.unblockLabel', { username: u.username })}
              variant="secondary"
              disabled={busy !== null}
              loading={busy === u.userId}
              onPress={() => void unblock(u)}
            />
          }
        />
      ))}
    </Screen>
  );
}
