import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { radius, sizes, spacing } from '@/ui/tokens';

/**
 * D106: in preview builds (and development builds on the test source), support pays nothing: this
 * line says so wherever support can be started. One label, read as a whole by screen readers.
 */
export function TestPaymentNote() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={t('support.testPayment')}
      style={[styles.note, { borderColor: colors.border }]}
      testID="test-payment-note"
    >
      <Ionicons
        name="flask-outline"
        size={sizes.icon}
        color={colors.text}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <Text variant="label" style={styles.text}>
        {t('support.testPayment')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.m,
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.s,
  },
  text: { flex: 1, minWidth: 0 },
});
