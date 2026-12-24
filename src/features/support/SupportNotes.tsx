import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Hero } from '@/ui/hero/Hero';
import { SceneCard } from '@/ui/SceneCard';
import { SupporterBadge } from '@/ui/SupporterBadge';
import { Text } from '@/ui/Text';
import { sizes, spacing } from '@/ui/tokens';

const LAMP_ROW = ['pomegranate', 'sevan', 'olive'] as const;

/** Decorative pictures: the text beside them says the same. */
function Decor({ children }: { children: ReactNode }) {
  return (
    <View
      style={styles.decor}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </View>
  );
}

/** Monthly: what every monthly supporter gets, the same at every amount (D92). */
export function PerksCard() {
  const { t } = useTranslation();
  return (
    <SceneCard>
      <View style={styles.stack}>
        <Text variant="label" color="textMuted">
          {t('support.perksTitle')}
        </Text>
        <View style={styles.row}>
          <Decor>
            <SupporterBadge size="s" />
          </Decor>
          <Text variant="label" style={styles.flex}>
            {t('support.perkBadge')}
          </Text>
        </View>
        <View style={styles.row}>
          <Decor>
            <View style={styles.lamps}>
              {LAMP_ROW.map((id) => (
                <Hero key={id} mood="idle" size="s" lampStyle={id} showStreakGrowth={false} />
              ))}
            </View>
          </Decor>
          <Text variant="label" style={styles.flex}>
            {t('support.perkLamp')}
          </Text>
        </View>
        <Text variant="caption" color="textMuted">
          {t('support.perksSame')}
        </Text>
      </View>
    </SceneCard>
  );
}

/** Once: nothing renews, and the badge and lamps come with monthly support. */
export function OnceNote() {
  const { t } = useTranslation();
  return (
    <SceneCard>
      <View style={styles.stack}>
        <Text variant="label">{t('support.onceNoteTitle')}</Text>
        <Text variant="caption" color="textMuted">
          {t('support.onceNoteBody')}
        </Text>
      </View>
    </SceneCard>
  );
}

/** Support already runs through the other store: manage it there; no monthly purchase here. */
export function OtherStoreCard({
  price,
  store,
  device,
}: {
  price: string;
  store: string;
  device: string;
}) {
  const { t } = useTranslation();
  return (
    <SceneCard>
      <View style={styles.stack}>
        <View style={styles.row}>
          <Decor>
            <SupporterBadge size="s" />
          </Decor>
          <Text variant="label" accessibilityRole="header" style={styles.flex}>
            {t('support.otherStoreTitle')}
          </Text>
        </View>
        <Text>{t('support.otherStoreBody', { price, store, device })}</Text>
      </View>
    </SceneCard>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  flex: { flex: 1 },
  decor: { width: sizes.hero.s * 2, alignItems: 'center' },
  lamps: { flexDirection: 'row', marginHorizontal: -spacing.m },
});
