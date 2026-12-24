import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';

import { Hero } from '@/ui/hero/Hero';
import { SceneCard } from '@/ui/SceneCard';
import { SupporterBadge } from '@/ui/SupporterBadge';
import { Text } from '@/ui/Text';
import { sizes, spacing } from '@/ui/tokens';

const LAMP_ROW = ['pomegranate', 'sevan', 'olive'] as const;

/** How much each small lamp tucks behind the one before it. */
const LAMP_OVERLAP = spacing.m;
/**
 * The picture column: exactly as wide as the three small lamps really are (each is drawn in its
 * own sizes.hero.s box), so nothing reaches past it. The badge is centred in the same column.
 */
export const PICTURE_WIDTH = LAMP_ROW.length * sizes.hero.s - (LAMP_ROW.length - 1) * LAMP_OVERLAP;
const PICTURE_GAP = spacing.m;
/** Narrower than this (times the text size), the text beside the pictures wraps too much. */
const MIN_TEXT_WIDTH = 140;

/**
 * Side by side when the text still gets enough room; otherwise each picture goes above its text.
 * `width` is the card's inner width (null before it is measured).
 */
export function perksStacked(width: number | null, fontScale: number): boolean {
  if (width === null) return fontScale > 1.3;
  return width - PICTURE_WIDTH - PICTURE_GAP < MIN_TEXT_WIDTH * Math.max(fontScale, 1);
}

/** Decorative pictures: the text beside them says the same. */
function Decor({ children, small = false }: { children: ReactNode; small?: boolean }) {
  return (
    <View
      style={small ? styles.decorSmall : styles.decor}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {children}
    </View>
  );
}

/** One perk: the picture column, then the text taking the rest of the width and wrapping. */
function PerkRow({
  stacked,
  picture,
  text,
}: {
  stacked: boolean;
  picture: ReactNode;
  text: string;
}) {
  return (
    <View style={stacked ? styles.perkStacked : styles.perk}>
      <Decor>{picture}</Decor>
      <Text variant="label" align={stacked ? 'center' : undefined} style={!stacked && styles.flex}>
        {text}
      </Text>
    </View>
  );
}

/** Monthly: what every monthly supporter gets, the same at every amount (D92). */
export function PerksCard() {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState<number | null>(null);
  const stacked = perksStacked(width, fontScale);
  const measure = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  return (
    <SceneCard>
      <View style={styles.stack} onLayout={measure} testID="support-perks">
        <Text variant="label" color="textMuted">
          {t('support.perksTitle')}
        </Text>
        <PerkRow
          stacked={stacked}
          picture={<SupporterBadge size="m" />}
          text={t('support.perkBadge')}
        />
        <PerkRow
          stacked={stacked}
          picture={
            <View style={styles.lamps}>
              {LAMP_ROW.map((id, i) => (
                <View key={id} style={i > 0 && styles.tucked}>
                  <Hero mood="idle" size="s" lampStyle={id} showStreakGrowth={false} />
                </View>
              ))}
            </View>
          }
          text={t('support.perkLamp')}
        />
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
          <Decor small>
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
  perk: { flexDirection: 'row', alignItems: 'center', gap: PICTURE_GAP },
  perkStacked: { alignItems: 'center', gap: spacing.xs },
  decorSmall: { alignItems: 'center' },
  decor: { width: PICTURE_WIDTH, alignItems: 'center', justifyContent: 'center' },
  lamps: { flexDirection: 'row', width: PICTURE_WIDTH },
  tucked: { marginLeft: -LAMP_OVERLAP },
});
