import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { InviterPreview } from '@/api/friendsApi';
import { DEFAULT_AVATAR_ID } from '@/domain/avatars.ts';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { Hero } from '@/ui/hero/Hero';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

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
    setState(reply.ok ? { step: 'sent', inviter } : { step: 'error', error: reply.error, inviter });
  };

  const inviter = 'inviter' in state ? state.inviter : null;
  const name = inviter?.username ?? null;
  const avatar = inviter?.avatarId ?? DEFAULT_AVATAR_ID;

  let body: ReactNode;
  if (!deps && state.step !== 'error') {
    body = (
      <>
        <Text align="center">{t('friends.invite.someone')}</Text>
        <Text align="center" color="textMuted">
          {t('friends.invite.needAccount')}
        </Text>
        <Button label={t('friends.invite.signUp')} onPress={onSignUp} fullWidth />
        <Button
          label={t('friends.invite.signIn')}
          variant="secondary"
          onPress={onSignIn}
          fullWidth
        />
      </>
    );
  } else if (state.step === 'preview') {
    body = <Text color="textMuted">{t('common.loading')}</Text>;
  } else if (state.step === 'error') {
    body = (
      <>
        <Text align="center" color="errorText" accessibilityLiveRegion="polite">
          {t(`friends.errors.${state.error}`)}
        </Text>
        <Button label={t('friends.invite.toFriends')} onPress={onToFriends} fullWidth />
      </>
    );
  } else if (state.step === 'sent') {
    body = (
      <>
        <Text align="center" color="successText" accessibilityLiveRegion="polite">
          {t('friends.invite.sent', { username: name ?? '' })}
        </Text>
        <Button label={t('friends.invite.toFriends')} onPress={onToFriends} fullWidth />
      </>
    );
  } else {
    body = (
      <>
        {name ? (
          <>
            <Avatar id={avatar} size="l" accessibilityLabel={t(`profile.avatars.${avatar}`)} />
            <Text variant="heading" align="center">
              {t('friends.invite.invitedBy', { username: name })}
            </Text>
          </>
        ) : (
          <Text align="center">{t('friends.invite.someone')}</Text>
        )}
        <Button
          label={t('friends.invite.send')}
          loading={state.step === 'sending'}
          onPress={() => void send(state.inviter)}
          fullWidth
        />
        <Button label={t('friends.invite.later')} variant="ghost" onPress={onLater} fullWidth />
      </>
    );
  }

  return (
    <Screen scroll>
      <Text variant="title">{t('friends.invite.title')}</Text>
      <View style={styles.hero}>
        <Hero mood={state.step === 'sent' ? 'cheer' : 'wave'} size="m" />
      </View>
      <View style={styles.body}>{body}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center' },
  body: { alignItems: 'center', gap: spacing.m },
});
