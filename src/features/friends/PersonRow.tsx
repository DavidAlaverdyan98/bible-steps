import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { DEFAULT_AVATAR_ID, type AvatarId } from '@/domain/avatars.ts';
import { useSupportEnabled } from '@/features/support/useSupport';
import { Avatar } from '@/ui/Avatar';
import { SupporterBadge } from '@/ui/SupporterBadge';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

export type PersonRowProps = {
  username: string;
  avatarId: AvatarId | null;
  subtitle?: string;
  /** Shown on the right: a streak, or buttons. */
  trailing?: ReactNode;
  stackActions?: boolean;
  /**
   * D92: the server said this person shows the supporter badge. Shown only with support on; the
   * server never says more than this one yes or no.
   */
  supporter?: boolean;
  /** Makes the row a button (opens the friend's profile). */
  onPress?: { action: () => void; label: string };
};

/** One person in a Friends list: avatar, username, a line under it, and what sits on the right. */
export function PersonRow({
  username,
  avatarId,
  subtitle,
  trailing,
  stackActions,
  onPress,
  supporter = false,
}: PersonRowProps) {
  const { t } = useTranslation();
  const badge = useSupportEnabled() && supporter;
  const { colors } = useTheme();
  const shown = avatarId ?? DEFAULT_AVATAR_ID;
  const body = (
    <>
      <Avatar id={shown} size="s" accessibilityLabel={t(`profile.avatars.${shown}`)} />
      <View style={styles.text}>
        <View style={styles.name}>
          <Text variant="label">{username}</Text>
          {badge ? <SupporterBadge /> : null}
        </View>
        {subtitle ? (
          <Text variant="caption" color="textMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </>
  );
  if (stackActions && !onPress) {
    return (
      <View style={styles.stacked}>
        <View style={styles.row}>{body}</View>
        {trailing}
      </View>
    );
  }
  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={badge ? `${onPress.label}, ${t('support.badge')}` : onPress.label}
        onPress={onPress.action}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceAlt }]}
      >
        {body}
        {trailing}
      </Pressable>
    );
  }
  return (
    <View style={styles.row}>
      {body}
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  stacked: { gap: spacing.s, paddingBottom: spacing.s },
  name: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    minHeight: sizes.touchTarget,
    paddingVertical: spacing.s,
  },
  text: { flex: 1, gap: spacing.xs / 2 },
});
