import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { IconButton } from '@/ui/IconButton';
import { ProgressBar } from '@/ui/ProgressBar';
import { spacing } from '@/ui/tokens';

export const ONBOARDING_STEPS = 3;

/** Back, and how far through onboarding the user is. */
export function OnboardingHeader({ step, onBack }: { step: number; onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <IconButton icon="chevron-back" label={t('onboarding.back')} onPress={onBack} />
      <View style={styles.bar}>
        <ProgressBar done={step} total={ONBOARDING_STEPS} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  bar: { flex: 1 },
});
