import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { TestPaymentNote } from '@/features/support/TestPaymentNote';
import { SceneCard } from '@/ui/SceneCard';
import { SupporterBadge } from '@/ui/SupporterBadge';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';
import { edgeDepth, radius, sizes, spacing } from '@/ui/tokens';

export type SupportCardProps = {
  onPress: () => void;
  /** D106: the test payment source is in use (preview builds): the card says no money is taken. */
  testPayment?: boolean;
};

/**
 * D92: the way into Support on Me, for someone who isn't (or no longer is) a supporter. The
 * supporter badge (still; the streak card above already shows the lamp), a title, one sentence and
 * a gold button.
 * The whole card is one button for screen readers; pressing anywhere opens Support.
 */
export function SupportCard({ onPress, testPayment = false }: SupportCardProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const title = t('support.card.title');
  const body = t('support.card.body');
  const action = t('support.card.action');
  // D106: preview builds pay with the test source; the card says so before anything is chosen.
  const words = `${action}. ${title}. ${body}`;
  const label = testPayment ? `${words} ${t('support.testPayment')}` : words;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID="support-card"
    >
      {({ pressed }) => (
        <SceneCard>
          <View style={styles.top}>
            <View
              testID="support-card-badge"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <SupporterBadge size="m" />
            </View>
            <View style={styles.words} testID="support-card-words">
              <Text variant="heading">{title}</Text>
              <Text color="textMuted">{body}</Text>
            </View>
          </View>
          {testPayment ? <TestPaymentNote /> : null}
          {/* Drawn like Button (a face on a 3D edge); the card itself is what is pressed. */}
          <View style={styles.button}>
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.edge,
                { backgroundColor: colors.supportActionEdge },
              ]}
            />
            <View
              style={[
                styles.face,
                { backgroundColor: colors.supportAction },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="heart"
                size={sizes.icon}
                color={colors.onSupportAction}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
              <Text variant="button" color="onSupportAction" align="center" style={styles.label}>
                {action}
              </Text>
            </View>
          </View>
        </SceneCard>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  words: { flex: 1, minWidth: 0, gap: spacing.xs },
  button: { alignSelf: 'stretch', paddingBottom: edgeDepth },
  edge: { top: edgeDepth, borderRadius: radius.m },
  face: {
    minHeight: sizes.buttonMinHeight,
    borderRadius: radius.m,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.s,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.m,
  },
  pressed: { transform: [{ translateY: edgeDepth }] },
  label: { flexShrink: 1 },
});
