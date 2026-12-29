import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AVATAR_IDS, DEFAULT_AVATAR_ID, type AvatarId } from '@/domain/avatars.ts';
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from '@/domain/config.ts';
import { checkUsername, type UsernameReason } from '@/domain/username.ts';
import { numberedUsername, suggestUsername } from '@/domain/usernameSuggestion.ts';
import { useAccount } from '@/state/account';
import { moments } from '@/lib/moments';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import {
  borderWidth,
  fontFamilyFor,
  maxFontSizeMultiplier,
  radius,
  sizes,
  spacing,
  typography,
} from '@/ui/tokens';

import { ProfileNotice } from './ProfileNotice';
import type { ProfileSaveError, ProfileSaveResult } from './saveProfile';
import { USERNAME_LISTS } from './usernameLists';

export type ProfileEditProps = {
  initialUsername: string | null;
  initialAvatarId: AvatarId | null;
  /** First-time setup (e.g. from Friends tab) shows a welcome subtitle; editing shows Back. */
  firstTime?: boolean;
  onBack?: () => void;
  /** A calm note above the form (D80: after a rename by David). */
  notice?: string;
  onSave: (values: { username: string; avatarId: AvatarId }) => Promise<ProfileSaveResult>;
  onSaved?: () => void;
};

type StatusMessage =
  | { tone: 'neutral'; text: string }
  | { tone: 'valid'; text: string }
  | { tone: 'error'; text: string };

function reasonKey(reason: UsernameReason) {
  switch (reason) {
    case 'length':
      return 'profile.errorLength' as const;
    case 'characters':
      return 'profile.errorCharacters' as const;
    case 'dots':
      return 'profile.errorDots' as const;
    case 'offensive':
    case 'reserved':
      return 'profile.notAllowed' as const;
  }
}

function serverErrorKey(error: ProfileSaveError) {
  switch (error) {
    case 'taken':
      return 'profile.taken' as const;
    case 'not_allowed':
      return 'profile.notAllowed' as const;
    case 'length':
      return 'profile.errorLength' as const;
    case 'characters':
      return 'profile.errorCharacters' as const;
    case 'dots':
      return 'profile.errorDots' as const;
    case 'offline':
      return 'profile.offline' as const;
    case 'failed':
      return 'profile.failed' as const;
  }
}

/** S18: username field with live checks (D19, R37) and 16 preset avatars (R26, D74). */
export function ProfileEditScreen({
  initialUsername,
  initialAvatarId,
  firstTime = false,
  onBack,
  notice,
  onSave,
  onSaved,
}: ProfileEditProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const email = useAccount((s) => s.email);
  const [username, setUsername] = useState(
    () => initialUsername ?? (firstTime ? suggestUsername(email, USERNAME_LISTS, Math.random) : ''),
  );
  const [alternative, setAlternative] = useState(false);
  const [avatarId, setAvatarId] = useState<AvatarId>(initialAvatarId ?? DEFAULT_AVATAR_ID);
  const [focused, setFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<ProfileSaveError | null>(null);

  const liveCheck = useMemo(() => checkUsername(username, USERNAME_LISTS), [username]);

  const status: StatusMessage = useMemo(() => {
    const bounds = { min: USERNAME_MIN_LENGTH, max: USERNAME_MAX_LENGTH };
    if (alternative) return { tone: 'neutral', text: t('profile.trySuggestion') };
    if (serverError) return { tone: 'error', text: t(serverErrorKey(serverError), bounds) };
    if (username.length === 0) return { tone: 'neutral', text: t('profile.hint', bounds) };
    if (liveCheck.ok) return { tone: 'valid', text: t('profile.looksGood') };
    return { tone: 'error', text: t(reasonKey(liveCheck.error), bounds) };
  }, [alternative, serverError, username, liveCheck, t]);

  const canSave = liveCheck.ok && !saving;

  const handleChangeText = (value: string) => {
    setUsername(value);
    setAlternative(false);
    if (serverError !== null) setServerError(null);
  };

  const handleSelectAvatar = (id: AvatarId) => {
    if (id !== avatarId) {
      setAvatarId(id);
      if (serverError !== null) setServerError(null);
      moments.select();
    }
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    setAlternative(false);
    setServerError(null);
    const result = await onSave({ username, avatarId });
    setSaving(false);
    if (result.ok) {
      onSaved?.();
    } else if (result.error === 'taken' && firstTime && initialUsername === null) {
      const next = numberedUsername(username, USERNAME_LISTS, Math.random);
      if (!next) {
        setServerError(result.error);
        return;
      }
      setUsername(next);
      setAlternative(true);
    } else {
      setServerError(result.error);
    }
  };

  const borderColor =
    status.tone === 'error'
      ? colors.error
      : focused
        ? colors.primary
        : status.tone === 'valid'
          ? colors.success
          : colors.border;

  return (
    <Screen
      scroll
      footer={
        <Button
          label={t('profile.save')}
          onPress={() => void handleSave()}
          disabled={!canSave}
          loading={saving}
          fullWidth
        />
      }
    >
      <View style={styles.headerRow}>
        {onBack ? (
          <IconButton icon="arrow-back" label={t('courses.back')} onPress={onBack} />
        ) : null}
        <View style={styles.headerText}>
          <Text variant="title">
            {firstTime ? t('profile.setupTitle') : t('profile.editTitle')}
          </Text>
          {firstTime ? <Text color="textMuted">{t('profile.setupSubtitle')}</Text> : null}
        </View>
      </View>

      {notice ? <ProfileNotice text={notice} /> : null}

      <View style={styles.preview}>
        <Avatar id={avatarId} size="l" accessibilityLabel={t(`profile.avatars.${avatarId}`)} />
        <Text variant="heading" color={username.length > 0 ? 'text' : 'textMuted'}>
          {username.length > 0 ? `@${username}` : t('profile.usernamePlaceholder')}
        </Text>
      </View>

      <View style={styles.section}>
        <Text variant="label">{t('profile.usernameLabel')}</Text>
        <TextInput
          value={username}
          onChangeText={handleChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={t('profile.usernamePlaceholder')}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          returnKeyType="done"
          onSubmitEditing={() => void handleSave()}
          editable={!saving}
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          accessibilityLabel={t('profile.usernameLabel')}
          accessibilityHint={t('profile.hint', {
            min: USERNAME_MIN_LENGTH,
            max: USERNAME_MAX_LENGTH,
          })}
          style={[
            styles.input,
            { fontFamily: fontFamilyFor(username || t('profile.usernamePlaceholder'), 700) },
            {
              backgroundColor: colors.surface,
              borderColor,
              color: colors.text,
            },
          ]}
        />
        <View style={styles.statusRow} accessibilityLiveRegion="polite">
          {status.tone === 'valid' ? (
            <Ionicons name="checkmark-circle" size={18} color={colors.successText} />
          ) : status.tone === 'error' ? (
            <Ionicons name="alert-circle" size={18} color={colors.errorText} />
          ) : null}
          <Text
            variant="caption"
            color={
              status.tone === 'valid'
                ? 'successText'
                : status.tone === 'error'
                  ? 'errorText'
                  : 'textMuted'
            }
            style={styles.statusText}
          >
            {status.text}
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text variant="label">{t('profile.avatarLabel')}</Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('profile.avatarLabel')}
          style={styles.grid}
        >
          {AVATAR_IDS.map((id) => {
            const selected = id === avatarId;
            return (
              <View key={id} style={styles.gridCell}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected, disabled: saving }}
                  accessibilityLabel={t(`profile.avatars.${id}`)}
                  disabled={saving}
                  onPress={() => handleSelectAvatar(id)}
                  style={[
                    styles.avatarButton,
                    {
                      borderColor: selected ? colors.primary : 'transparent',
                      backgroundColor: selected ? colors.primarySoft : 'transparent',
                    },
                  ]}
                >
                  <Avatar id={id} size="m" />
                  {selected ? (
                    <View
                      style={[
                        styles.checkBadge,
                        { backgroundColor: colors.primary, borderColor: colors.surface },
                      ]}
                    >
                      <Ionicons name="checkmark" size={12} color={colors.onPrimary} />
                    </View>
                  ) : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  headerText: { flex: 1, gap: spacing.xs },
  preview: { alignItems: 'center', gap: spacing.s, paddingVertical: spacing.s },
  section: { gap: spacing.s },
  input: {
    minHeight: sizes.buttonMinHeight,
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.m,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statusText: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs },
  gridCell: { width: '25%', alignItems: 'center', padding: spacing.xs },
  avatarButton: {
    minWidth: sizes.touchTarget,
    minHeight: sizes.touchTarget,
    padding: spacing.xs,
    borderRadius: radius.round,
    borderWidth: borderWidth.ring - 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 20,
    height: 20,
    borderRadius: radius.round,
    borderWidth: borderWidth.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
