import Ionicons from '@expo/vector-icons/Ionicons';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type HostInstance } from 'react-native';

import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing } from '@/ui/tokens';

export type CertificateProps = {
  courseTitle: string;
  date: string;
  ref?: Ref<HostInstance>;
};

/**
 * S16: a simple certificate card, shared as an image (D67). No name (the app holds none, R26) and
 * no sacred imagery: the app's name, "Course complete", the course and the date, in gold.
 */
export function Certificate({ courseTitle, date, ref }: CertificateProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View
      ref={ref}
      collapsable={false}
      accessible
      accessibilityLabel={t('milestone.certificateLabel', { course: courseTitle, date })}
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.gold }]}
    >
      <Text variant="label" color="textMuted" align="center">
        {t('milestone.certificateBrand')}
      </Text>
      <View style={[styles.badge, { backgroundColor: colors.gold }]}>
        <Ionicons name="ribbon" size={sizes.icon * 2} color={colors.onGold} />
      </View>
      <Text variant="heading" align="center">
        {t('milestone.certificateHeading')}
      </Text>
      <Text variant="title" align="center" accessibilityRole="none">
        {courseTitle}
      </Text>
      <Text color="textMuted" align="center">
        {date}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: borderWidth.ring,
    borderRadius: radius.m,
    padding: spacing.xl,
    gap: spacing.m,
    alignItems: 'center',
  },
  badge: {
    width: sizes.icon * 4,
    height: sizes.icon * 4,
    borderRadius: radius.round,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
