import { useTranslation } from 'react-i18next';
import type { PlanChange } from '@/domain/supportOffers.ts';
import { StyleSheet, View } from 'react-native';

import type { PurchaseKind } from '@/domain/supportPurchase.ts';
import { useContentLanguage } from '@/state/selectors';
import { Button } from '@/ui/Button';
import { Hero } from '@/ui/hero/Hero';
import { lampStyle, type LampStyleId } from '@/ui/hero/lampStyles';
import { SceneCard } from '@/ui/SceneCard';
import { Screen } from '@/ui/Screen';
import { SupporterBadge } from '@/ui/SupporterBadge';
import { Text } from '@/ui/Text';
import { TextLink } from '@/ui/TextLink';
import { useRoadColors } from '@/ui/theme';
import { sizes, spacing } from '@/ui/tokens';

const CHANGED = {
  next_payment: 'support.thanksPlanNextPayment',
  now_refund: 'support.thanksPlanChanged',
  next_renewal: 'support.thanksPlanNextRenewal',
} as const;

export type SupportThanksScreenProps = {
  kind: PurchaseKind;
  username: string | null;
  /** Monthly: the lamp this purchase gave, if any (a plan change or no lamp left gives none). */
  lamp: LampStyleId | null;
  /** Monthly: true when this was the first lamp ever ("Your first monthly lamp"). */
  firstLamp: boolean;
  /** A plan change: the new monthly price, and when it starts (D92). */
  change: { price: string; when: PlanChange } | null;
  onSeeLamps: () => void;
  onBackToLearning: () => void;
};

/**
 * D92, the thank-you (docs/sketches/support/screens/SupportThanks*.png), shown only after the
 * server confirmed the purchase. Monthly: the badge and the new lamp. Once: only a thank-you.
 */
export function SupportThanksScreen(props: SupportThanksScreenProps) {
  const { kind, username, lamp, firstLamp, change } = props;
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const road = useRoadColors();
  const monthly = kind === 'monthly';
  const footer = (
    <View style={styles.footer}>
      {monthly ? (
        <Button label={t('support.seeLamps')} onPress={props.onSeeLamps} fullWidth />
      ) : null}
      {monthly ? (
        <TextLink
          label={t('support.backToLearning')}
          role="button"
          onPress={props.onBackToLearning}
        />
      ) : (
        <Button label={t('support.backToLearning')} onPress={props.onBackToLearning} fullWidth />
      )}
    </View>
  );
  return (
    <Screen scroll background={road.sky} footer={footer}>
      <View style={styles.hero}>
        <Hero mood="cheer" size="l" lampStyle={lamp ?? undefined} />
      </View>
      <Text variant="title" accessibilityRole="header" align="center">
        {username ? t('support.thanksTitle', { username }) : t('support.thanksTitleNoName')}
      </Text>
      <Text color="textMuted" align="center">
        {change ? t(CHANGED[change.when], { price: change.price }) : t('support.thanksBody')}
      </Text>
      {monthly ? (
        <SceneCard>
          <View style={styles.stack}>
            <View style={styles.row}>
              <View
                style={styles.icon}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <SupporterBadge size="m" />
              </View>
              <View style={styles.flex}>
                <Text variant="label">{t('support.thanksBadge')}</Text>
                <Text variant="caption" color="textMuted">
                  {t('support.thanksBadgeNote')}
                </Text>
              </View>
            </View>
            {lamp ? (
              <View style={styles.row}>
                <View
                  style={styles.icon}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Hero mood="idle" size="s" lampStyle={lamp} showStreakGrowth={false} />
                </View>
                <View style={styles.flex}>
                  <Text variant="label">{lampStyle(lamp).name[lang]}</Text>
                  <Text variant="caption" color="textMuted">
                    {t(firstLamp ? 'support.thanksFirstLamp' : 'support.thanksNewLamp')}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        </SceneCard>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: spacing.m },
  footer: { gap: spacing.xs, alignItems: 'stretch' },
  stack: { gap: spacing.m },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  icon: { width: sizes.hero.s, alignItems: 'center' },
  flex: { flex: 1 },
});
