import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View, type HostInstance } from 'react-native';

import type { Friend } from '@/api/friendsApi';
import { DEFAULT_AVATAR_ID } from '@/domain/avatars.ts';
import { REPORT_NOTE_MAX_LENGTH, REPORT_REASONS, type ReportReason } from '@/domain/config.ts';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { IconButton } from '@/ui/IconButton';
import { Screen } from '@/ui/Screen';
import { Sheet } from '@/ui/Sheet';
import { StreakChip } from '@/ui/StreakChip';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import {
  borderWidth,
  fontFamily,
  maxFontSizeMultiplier,
  radius,
  sizes,
  spacing,
  typography,
} from '@/ui/tokens';

import { withSession, type FriendsDeps, type FriendsError } from './friendsFlow';
import { useCourseNames } from './FriendsScreen';

export type FriendProfileScreenProps = {
  /** null: no longer a friend (removed elsewhere, or a stale link). */
  friend: Friend | null;
  deps: FriendsDeps;
  onBack: () => void;
  /** After remove or block: back to the list, which reloads. */
  onGone: () => void;
};

type Open = 'remove' | 'block' | 'report' | null;

/** S21 Friend profile (R35, R36): what a friend shares, and Remove, Block, Report. No messages. */
export function FriendProfileScreen({ friend, deps, onBack, onGone }: FriendProfileScreenProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const courseNames = useCourseNames();
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<FriendsError | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [reported, setReported] = useState(false);
  const cancelRef = useRef<HostInstance>(null);

  if (!friend) {
    return (
      <Screen scroll>
        <IconButton icon="arrow-back" label={t('friends.profile.back')} onPress={onBack} />
        <EmptyState line={t('friends.profile.notFound')} />
      </Screen>
    );
  }

  const name = friend.username;
  const courses = courseNames(friend.courseIds);
  const avatar = friend.avatarId ?? DEFAULT_AVATAR_ID;

  const close = () => {
    if (busy) return;
    setOpen(null);
    setError(null);
  };

  const run = async (action: 'remove_friend' | 'block') => {
    setBusy(true);
    setError(null);
    const reply = await withSession(() => deps.api.act(action, friend.userId), deps.refresh);
    setBusy(false);
    if (!reply.ok) return setError(reply.error);
    setOpen(null);
    onGone();
  };

  const sendReport = async () => {
    if (!reason) return;
    setBusy(true);
    setError(null);
    const reply = await withSession(
      () => deps.api.report(friend.userId, reason, note),
      deps.refresh,
    );
    setBusy(false);
    if (!reply.ok) return setError(reply.error);
    setOpen(null);
    setReported(true);
    setReason(null);
    setNote('');
  };

  const errorLine = error ? (
    <Text color="errorText" accessibilityLiveRegion="polite">
      {t(`friends.errors.${error}`)}
    </Text>
  ) : null;

  return (
    <Screen scroll>
      <IconButton icon="arrow-back" label={t('friends.profile.back')} onPress={onBack} />
      <View style={styles.top}>
        <Avatar id={avatar} size="l" accessibilityLabel={t(`profile.avatars.${avatar}`)} />
        <Text variant="title">{name}</Text>
        <StreakChip days={friend.streak} />
      </View>

      <View style={styles.section}>
        <Text variant="label" accessibilityRole="header">
          {t('friends.profile.courses')}
        </Text>
        <Text color="textMuted">
          {courses.length > 0 ? courses.join(' · ') : t('friends.noCourses')}
        </Text>
      </View>

      {reported ? (
        <Text color="successText" accessibilityLiveRegion="polite">
          {t('friends.profile.reported')}
        </Text>
      ) : null}

      <View style={styles.section}>
        <Button
          label={t('friends.profile.remove')}
          variant="secondary"
          onPress={() => setOpen('remove')}
          fullWidth
        />
        <Button
          label={t('friends.profile.block')}
          variant="secondary"
          onPress={() => setOpen('block')}
          fullWidth
        />
        <Button
          label={t('friends.profile.report')}
          variant="ghost"
          onPress={() => setOpen('report')}
          fullWidth
        />
      </View>

      <Sheet
        visible={open === 'remove' || open === 'block'}
        onRequestClose={close}
        focusRef={cancelRef}
      >
        <View style={styles.sheet}>
          <Text variant="heading" accessibilityRole="header">
            {open === 'block'
              ? t('friends.profile.blockTitle', { username: name })
              : t('friends.profile.removeTitle', { username: name })}
          </Text>
          <Text>
            {open === 'block' ? t('friends.profile.blockBody') : t('friends.profile.removeBody')}
          </Text>
          {errorLine}
          <Button
            label={open === 'block' ? t('friends.profile.block') : t('friends.profile.remove')}
            variant="danger"
            loading={busy}
            onPress={() => void run(open === 'block' ? 'block' : 'remove_friend')}
            fullWidth
          />
          <Button
            ref={cancelRef}
            label={t('common.cancel')}
            variant="ghost"
            onPress={close}
            fullWidth
          />
        </View>
      </Sheet>

      <Sheet visible={open === 'report'} onRequestClose={close} focusRef={cancelRef}>
        <View style={styles.sheet}>
          <Text variant="heading" accessibilityRole="header">
            {t('friends.profile.reportTitle', { username: name })}
          </Text>
          <Text>{t('friends.profile.reportBody')}</Text>
          <View accessibilityRole="radiogroup" style={styles.reasons}>
            {REPORT_REASONS.map((r) => {
              const selected = r === reason;
              return (
                <Pressable
                  key={r}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={t(`friends.profile.reasons.${r}`)}
                  onPress={() => setReason(r)}
                  style={[
                    styles.reason,
                    {
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primarySoft : colors.surface,
                    },
                  ]}
                >
                  <Text variant="label">{t(`friends.profile.reasons.${r}`)}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={note}
            onChangeText={setNote}
            maxLength={REPORT_NOTE_MAX_LENGTH}
            multiline
            placeholder={t('friends.profile.noteLabel')}
            placeholderTextColor={colors.textMuted}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            accessibilityLabel={t('friends.profile.noteLabel')}
            style={[
              styles.input,
              { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
            ]}
          />
          <Text variant="caption" color="textMuted" align="right">
            {t('friends.profile.noteCount', { length: note.length, max: REPORT_NOTE_MAX_LENGTH })}
          </Text>
          {errorLine}
          <Button
            label={t('friends.profile.sendReport')}
            disabled={reason === null}
            loading={busy}
            onPress={() => void sendReport()}
            fullWidth
          />
          <Button
            ref={cancelRef}
            label={t('common.cancel')}
            variant="ghost"
            onPress={close}
            fullWidth
          />
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', gap: spacing.s },
  section: { gap: spacing.s },
  sheet: { gap: spacing.m },
  reasons: { gap: spacing.s },
  reason: {
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.l,
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
  },
  input: {
    minHeight: sizes.buttonMinHeight * 2,
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.m,
    fontFamily: fontFamily[700],
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    textAlignVertical: 'top',
  },
});
