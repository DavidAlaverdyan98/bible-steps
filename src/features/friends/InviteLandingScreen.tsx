import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { InviterPreview } from '@/api/friendsApi';
import { DEFAULT_AVATAR_ID } from '@/domain/avatars.ts';
import { moments } from '@/lib/moments';
import { Avatar } from '@/ui/Avatar';
import { HeroSheet } from '@/ui/HeroSheet';
import { Text } from '@/ui/Text';

import { withSession, type FriendsDeps, type FriendsError } from './friendsFlow';

export type InviteLandingScreenProps = {
  /** null: the link's code is malformed. */
  code: string | null;
  /** Signed in with an account that may use Friends (consent given, username chosen). */
  deps: FriendsDeps | null;
  onSignUp: () => void;
  onSignIn: () => void;
  onToFriends: () => void;
  onLater: () => void;
};

type State =
  | { step: 'preview' }
  | { step: 'ready'; inviter: InviterPreview }
  | { step: 'sending'; inviter: InviterPreview }
  | { step: 'sent'; inviter: InviterPreview }
  | { step: 'error'; error: FriendsError; inviter: InviterPreview | null };

/**
 * S22 Invite landing (R34, D20, D77): who invited you, and "Send friend request". The inviter still
 * has to accept. Signed out, the inviter can't be shown (every friends call needs an account), so
 * it says a friend invited you and offers sign-up first.
 */
export function InviteLandingScreen({
  code,
  deps,
  onSignUp,
  onSignIn,
  onToFriends,
  onLater,
}: InviteLandingScreenProps) {
  const { t } = useTranslation();
  const [state, setState] = useState<State>(
    code === null ? { step: 'error', error: 'invite_invalid', inviter: null } : { step: 'preview' },
  );

  useEffect(() => {
    if (!deps || code === null) return;
    let live = true;
    void withSession(() => deps.api.previewInvite(code), deps.refresh).then((reply) => {
      if (!live) return;
      setState(
        reply.ok
          ? { step: 'ready', inviter: reply.value }
          : { step: 'error', error: reply.error, inviter: null },
      );
    });
    return () => {
      live = false;
    };
  }, [deps, code]);

  const send = async (inviter: InviterPreview) => {
    if (!deps || code === null) return;
    setState({ step: 'sending', inviter });
    const reply = await withSession(() => deps.api.openInvite(code), deps.refresh);
    if (reply.ok && reply.value === 'accepted') moments.friend();
    setState(reply.ok ? { step: 'sent', inviter } : { step: 'error', error: reply.error, inviter });
  };

  const inviter = 'inviter' in state ? state.inviter : null;
  const name = inviter?.username ?? null;
  const avatar = inviter?.avatarId ?? DEFAULT_AVATAR_ID;

  const title = t('friends.invite.title');
  const leave = { label: t('friends.invite.toFriends'), onPress: onToFriends };
  if (!deps && state.step !== 'error')
    return (
      <HeroSheet
        screen
        visible
        title={title}
        line={t('friends.invite.someone')}
        onRequestClose={onLater}
        primary={{ label: t('friends.invite.signUp'), onPress: onSignUp }}
        secondary={{ label: t('friends.invite.signIn'), onPress: onSignIn }}
      >
        <Text color="textMuted">{t('friends.invite.needAccount')}</Text>
      </HeroSheet>
    );
  if (state.step === 'preview')
    return (
      <HeroSheet screen visible title={title} line={t('common.loading')} onRequestClose={onLater} />
    );
  if (state.step === 'error' || state.step === 'sent') {
    const failed = state.step === 'error';
    return (
      <HeroSheet
        screen
        visible
        title={title}
        variant={failed ? 'warning' : 'info'}
        primary={leave}
        onRequestClose={onToFriends}
      >
        <Text
          variant="label"
          color={failed ? 'errorText' : 'successText'}
          accessibilityLiveRegion="polite"
        >
          {failed
            ? t(`friends.errors.${state.error}`)
            : t('friends.invite.sent', { username: name ?? '' })}
        </Text>
      </HeroSheet>
    );
  }
  const sending = state.step === 'sending';
  return (
    <HeroSheet
      screen
      visible
      title={title}
      line={name ? t('friends.invite.invitedBy', { username: name }) : t('friends.invite.someone')}
      onRequestClose={sending ? undefined : onLater}
      primary={{ label: t('friends.invite.later'), onPress: onLater, disabled: sending }}
      secondary={{
        label: t('friends.invite.send'),
        loading: sending,
        onPress: () => void send(state.inviter),
      }}
    >
      {name ? (
        <Avatar id={avatar} size="l" accessibilityLabel={t(`profile.avatars.${avatar}`)} />
      ) : null}
    </HeroSheet>
  );
}
