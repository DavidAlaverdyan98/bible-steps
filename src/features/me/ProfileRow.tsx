import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AvatarId } from '@/domain/avatars.ts';
import type { LocalDate } from '@/domain/time.ts';
import { sinceMonth } from '@/i18n/format';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { SupporterBadge } from '@/ui/SupporterBadge';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing } from '@/ui/tokens';

export type ProfileRowProps = {
  /** Signed in: the username, or null when not chosen yet. Undefined without an account. */
  username: string | null | undefined;
  avatarId: AvatarId | null;
  /** D86: the first day with a finished lesson or Practice; the row hides the line before it. */
  firstDay: LocalDate | null;
  /** Signed in: Me → Profile (S18). */
  onEdit?: (() => void) | undefined;
  /** D92: an active supporter sees their badge next to their name. */
  supporter?: boolean;
};

/** S10: avatar, @username, "Learning since December 2026" and Edit. */
export function ProfileRow({
  username,
  avatarId,
  firstDay,
  onEdit,
  supporter = false,
}: ProfileRowProps) {
  const { t } = useTranslation();
  const c = useRoadColors();
  const since = firstDay ? sinceMonth(firstDay) : null;
  const name =
    username === undefined ? t('me.onThisPhone') : username ? `@${username}` : t('me.noUsername');
  return (
    <View style={styles.row} testID="profile-row">
      {/* The picture is round and needs no frame, as on every other screen; no picture yet: a round frame. */}
      {avatarId ? (
        <Avatar id={avatarId} size="l" />
      ) : (
        <View
          testID="avatar-empty"
          style={[styles.empty, { backgroundColor: c.panel, borderColor: c.border }]}
        >
          <Ionicons name="person" size={sizes.iconLarge} color={c.muted} accessible={false} />
        </View>
      )}
      <View style={styles.text}>
        <View style={styles.name}>
          <Text variant="heading">{name}</Text>
          {supporter ? <SupporterBadge /> : null}
        </View>
        {since ? (
          <Text variant="caption" color="textMuted">
            {t('me.learningSince', { month: t(`me.sinceMonth.${since.month}`), year: since.year })}
          </Text>
        ) : null}
      </View>
      {onEdit ? (
        <Button
          label={t('me.edit')}
          spokenLabel={t('me.editLabel')}
          variant="secondary"
          onPress={onEdit}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m, flexWrap: 'wrap' },
  empty: {
    width: sizes.avatar.l,
    height: sizes.avatar.l,
    borderRadius: radius.round,
    borderWidth: borderWidth.thin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: '40%', gap: spacing.xs / 2 },
  name: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
});
