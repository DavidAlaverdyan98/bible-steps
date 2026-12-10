import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { NEXT_EXERCISE_BUDGET_MS, START_BUDGET_MS, useSpeedReport } from '@/lib/speed';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

/**
 * D70 (on Me, every channel except production): how long the start and the step to the next
 * exercise took on this phone, against the budgets in docs/architecture.md.
 */
export function SpeedPanel() {
  const { t } = useTranslation();
  const { startMs, codeToHomeMs, next } = useSpeedReport();
  const over = (ms: number, budget: number) => (ms > budget ? ` · ${t('dev.speedOver')}` : '');

  return (
    <Card>
      <View style={styles.stack}>
        <Text variant="heading">{t('dev.speedTitle')}</Text>
        {codeToHomeMs === null && next === null ? <Text>{t('dev.speedNotYet')}</Text> : null}
        {startMs !== null ? (
          <Text>
            {t('dev.speedStart', { ms: startMs, budget: START_BUDGET_MS })}
            {over(startMs, START_BUDGET_MS)}
          </Text>
        ) : null}
        {codeToHomeMs !== null ? (
          <Text>{t('dev.speedCodeToHome', { ms: codeToHomeMs })}</Text>
        ) : null}
        {codeToHomeMs !== null && startMs === null ? (
          <Text color="textMuted">{t('dev.speedNoStartMark')}</Text>
        ) : null}
        {next ? (
          <Text>
            {t('dev.speedNext', {
              last: next.lastMs,
              slowest: next.slowestMs,
              budget: NEXT_EXERCISE_BUDGET_MS,
            })}
            {over(next.slowestMs, NEXT_EXERCISE_BUDGET_MS)}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.s } });
