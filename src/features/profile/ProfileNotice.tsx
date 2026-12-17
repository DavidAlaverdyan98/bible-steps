import { StyleSheet, View } from 'react-native';

import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { borderWidth, radius, spacing } from '@/ui/tokens';

/** A calm note at the top of S18, e.g. after David renamed the username (D80). Never an error. */
export function ProfileNotice({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.box, { backgroundColor: colors.primarySoft, borderColor: colors.border }]}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
    padding: spacing.m,
  },
});
