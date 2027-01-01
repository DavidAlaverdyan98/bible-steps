import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { SimAction } from '@/api/heroesApi';
import type { VerifyOutcome } from '@/domain/supportPayments.ts';
import { Button } from '@/ui/Button';
import { SceneCard } from '@/ui/SceneCard';
import { Text } from '@/ui/Text';
import { spacing } from '@/ui/tokens';

const ACTIONS = [
  ['cancel', 'heroes.simCancel'],
  ['resume', 'heroes.simResume'],
  ['grace', 'heroes.simGrace'],
  ['hold', 'heroes.simHold'],
  ['expire', 'heroes.simExpire'],
  ['refund', 'heroes.simRefund'],
  ['change_plan', 'heroes.simChangePlan'],
] as const satisfies readonly (readonly [SimAction, string])[];

const RESULT = {
  saved: 'heroes.simDone',
  ended: 'heroes.simDone',
  pending: 'heroes.pending',
  offline: 'heroes.offline',
  other_account: 'heroes.otherAccount',
  not_ours: 'heroes.simNothing',
  not_available: 'heroes.simNothing',
  failed: 'heroes.failed',
} as const satisfies Record<VerifyOutcome, string>;

/**
 * D106, H9: test payments only (development and preview builds on a local or test server): what a
 * store can do to a plan, sent through the server's simulated store. Never in store-test or
 * production builds (the test source isn't bundled there).
 */
export function HeroesTestControls({
  onSimulate,
  onForget,
}: {
  onSimulate: (action: SimAction) => Promise<VerifyOutcome>;
  /** Forgets this phone's test purchase, as a new phone would (to try Restore and sign-in). */
  onForget: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setResult(null);
    setResult(await work());
    setBusy(false);
  };
  return (
    <SceneCard>
      <View style={styles.stack}>
        <Text variant="label" accessibilityRole="header">
          {t('heroes.simTitle')}
        </Text>
        <Text color="textMuted">{t('heroes.simIntro')}</Text>
        {ACTIONS.map(([action, label]) => (
          <Button
            key={action}
            label={t(label)}
            variant="secondary"
            disabled={busy}
            onPress={() => void run(async () => t(RESULT[await onSimulate(action)]))}
          />
        ))}
        <Button
          label={t('heroes.simForget')}
          variant="ghost"
          disabled={busy}
          onPress={() =>
            void run(async () => {
              await onForget();
              return t('heroes.simForgotten');
            })
          }
        />
        {result ? (
          <Text accessibilityLiveRegion="polite" align="center">
            {result}
          </Text>
        ) : null}
      </View>
    </SceneCard>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.s } });
