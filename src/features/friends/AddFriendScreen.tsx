import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, TextInput, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import type { FoundUser, Invite } from '@/api/friendsApi';
import { inviteUrl } from '@/domain/inviteLink.ts';
import { moments } from '@/lib/moments';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import {
  borderWidth,
  colors as palettes,
  fontFamilyFor,
  maxFontSizeMultiplier,
  radius,
  sizes,
  spacing,
  typography,
} from '@/ui/tokens';

import {
  currentInvite,
  renewInvite,
  withSession,
  type FriendsError,
  type InviteDeps,
} from './friendsFlow';
import { PersonRow } from './PersonRow';

export type AddFriendScreenProps = {
  deps: InviteDeps;
  domain: string;
  onBack: () => void;
};

type Found =
  | { state: 'none' }
  | { state: 'found'; user: FoundUser }
  | { state: 'sent'; user: FoundUser; status: 'pending' | 'accepted' };

/** S20 Add friend (R34, D20): share the invite link or its QR code, or find an exact username. */
export function AddFriendScreen({ deps, domain, onBack }: AddFriendScreenProps) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<FriendsError | null>(null);
  const [renewed, setRenewed] = useState(false);
  const [qrShown, setQrShown] = useState(false);
  const [username, setUsername] = useState('');
  const [found, setFound] = useState<Found>({ state: 'none' });
  const [findBusy, setFindBusy] = useState(false);
  const [findError, setFindError] = useState<FriendsError | null>(null);

  /** The invite to share; made (or read back) the first time it's needed. */
  const ensureInvite = async (): Promise<Invite | null> => {
    if (invite) return invite;
    setInviteBusy(true);
    setInviteError(null);
    const reply = await currentInvite(deps);
    setInviteBusy(false);
    if (!reply.ok) {
      setInviteError(reply.error);
      return null;
    }
    setInvite(reply.value);
    return reply.value;
  };

  const share = async () => {
    const ready = await ensureInvite();
    if (!ready) return;
    const url = inviteUrl(domain, ready.code);
    await Share.share({ message: t('friends.add.shareMessage', { url }) }).catch(() => undefined);
  };

  const toggleQr = async () => {
    if (qrShown) return setQrShown(false);
    if (await ensureInvite()) setQrShown(true);
  };

  const renew = async () => {
    setInviteBusy(true);
    setInviteError(null);
    const reply = await renewInvite(deps);
    setInviteBusy(false);
    if (!reply.ok) return setInviteError(reply.error);
    setInvite(reply.value);
    setRenewed(true);
  };

  const find = async () => {
    const name = username.trim();
    if (name === '') return;
    setFindBusy(true);
    setFindError(null);
    setFound({ state: 'none' });
    const reply = await withSession(() => deps.api.search(name), deps.refresh);
    setFindBusy(false);
    if (reply.ok) setFound({ state: 'found', user: reply.value });
    else setFindError(reply.error);
  };

  const send = async (user: FoundUser) => {
    setFindBusy(true);
    setFindError(null);
    const reply = await withSession(() => deps.api.sendRequest(user.userId), deps.refresh);
    setFindBusy(false);
    if (!reply.ok) return setFindError(reply.error);
    if (reply.value === 'accepted') moments.friend();
    setFound({ state: 'sent', user, status: reply.value });
  };

  const until = invite
    ? new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'long' }).format(
        new Date(invite.expiresAt),
      )
    : null;
  // A QR code must stay dark on light to scan, in dark mode too.
  const qr = palettes.light;

  return (
    <Screen scroll>
      <View style={styles.header}>
        <IconButton icon="arrow-back" label={t('friends.add.back')} onPress={onBack} />
        <Text variant="title" style={styles.flex}>
          {t('friends.add.title')}
        </Text>
      </View>

      <Card>
        <View style={styles.card}>
          <Text variant="heading" accessibilityRole="header">
            {t('friends.add.inviteTitle')}
          </Text>
          <Text color="textMuted">{t('friends.add.inviteBody')}</Text>
          <Button
            label={t('friends.add.share')}
            icon="share-outline"
            loading={inviteBusy && !qrShown}
            disabled={inviteBusy}
            onPress={() => void share()}
            fullWidth
          />
          <Button
            label={qrShown ? t('friends.add.hideQr') : t('friends.add.showQr')}
            icon="qr-code-outline"
            variant="secondary"
            disabled={inviteBusy}
            onPress={() => void toggleQr()}
            fullWidth
          />
          {qrShown && invite ? (
            <View
              style={[styles.qr, { backgroundColor: qr.surface }]}
              accessible
              accessibilityRole="image"
              accessibilityLabel={t('friends.add.qrLabel')}
            >
              <QRCode
                value={inviteUrl(domain, invite.code)}
                size={sizes.qrCode}
                color={qr.text}
                backgroundColor={qr.surface}
              />
            </View>
          ) : null}
          {until ? (
            <Text variant="caption" color="textMuted">
              {t('friends.add.validUntil', { date: until })}
            </Text>
          ) : null}
          {invite ? (
            <Button
              label={t('friends.add.newLink')}
              variant="ghost"
              disabled={inviteBusy}
              onPress={() => void renew()}
            />
          ) : null}
          {renewed ? (
            <Text variant="caption" color="successText" accessibilityLiveRegion="polite">
              {t('friends.add.newLinkDone')}
            </Text>
          ) : null}
          {inviteError ? (
            <Text color="errorText" accessibilityLiveRegion="polite">
              {t(`friends.errors.${inviteError}`)}
            </Text>
          ) : null}
        </View>
      </Card>

      <Card>
        <View style={styles.card}>
          <Text variant="heading" accessibilityRole="header">
            {t('friends.add.findTitle')}
          </Text>
          <Text color="textMuted">{t('friends.add.findBody')}</Text>
          <TextInput
            value={username}
            onChangeText={(text) => {
              setUsername(text);
              setFound({ state: 'none' });
              setFindError(null);
            }}
            placeholder={t('profile.usernamePlaceholder')}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            returnKeyType="search"
            onSubmitEditing={() => void find()}
            editable={!findBusy}
            maxLength={64}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            accessibilityLabel={t('friends.add.usernameLabel')}
            style={[
              styles.input,
              { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
              { fontFamily: fontFamilyFor(username || t('profile.usernamePlaceholder'), 700) },
            ]}
          />
          <Button
            label={t('friends.add.find')}
            variant="secondary"
            icon="search"
            disabled={username.trim() === '' || findBusy}
            loading={findBusy && found.state === 'none'}
            onPress={() => void find()}
            fullWidth
          />
          {found.state !== 'none' ? (
            <PersonRow username={found.user.username} avatarId={found.user.avatarId} />
          ) : null}
          {found.state === 'found' ? (
            <Button
              label={t('friends.add.sendRequest')}
              loading={findBusy}
              onPress={() => void send(found.user)}
              fullWidth
            />
          ) : null}
          {found.state === 'sent' ? (
            <Text color="successText" accessibilityLiveRegion="polite">
              {found.status === 'accepted' ? t('friends.add.nowFriends') : t('friends.add.sent')}
            </Text>
          ) : null}
          {findError ? (
            <Text color="errorText" accessibilityLiveRegion="polite">
              {t(`friends.errors.${findError}`)}
            </Text>
          ) : null}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  flex: { flex: 1 },
  card: { gap: spacing.m },
  qr: {
    alignSelf: 'center',
    padding: sizes.qrQuietZone,
    borderRadius: radius.m,
  },
  input: {
    minHeight: sizes.buttonMinHeight,
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.m,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
});
