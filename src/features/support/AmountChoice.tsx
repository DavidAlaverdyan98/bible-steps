import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import type { PurchaseKind } from '@/domain/supportPurchase.ts';
import { Pressable3D } from '@/ui/Pressable3D';
import { Text } from '@/ui/Text';
import { useRoadColors, useTheme } from '@/ui/theme';
import { borderWidth, radius, sizes, spacing, typography } from '@/ui/tokens';

import type { SupportOffer } from './supportSource';

/** Monthly or Once (S-Support): two radios that look like a segmented switch. */
export function KindSwitch({
  kind,
  onChange,
}: {
  kind: PurchaseKind;
  onChange: (kind: PurchaseKind) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const road = useRoadColors();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('support.kind')}
      style={[styles.switch, { backgroundColor: road.pillEdge }]}
    >
      {(['monthly', 'once'] as const).map((k) => {
        const on = k === kind;
        return (
          <Pressable
            key={k}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(k)}
            style={[styles.segment, on && { backgroundColor: colors.surface }]}
          >
            <Text variant="label" align="center" color={on ? 'text' : 'textMuted'}>
              {t(k === 'monthly' ? 'support.monthly' : 'support.once')}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const GAP = spacing.s;
/** The tile's side padding and border. */
const TILE_EXTRA = spacing.xs * 2 + borderWidth.thin * 2;

/**
 * About how wide a price is in the bold heading font, in em, rounded up: digits 0.58, dots,
 * commas and spaces 0.3, anything else (currency letters and signs) 0.7.
 */
export function priceEm(label: string): number {
  let em = 0;
  for (const ch of label) em += /[0-9]/.test(ch) ? 0.58 : /[.,\s\u00a0]/.test(ch) ? 0.3 : 0.7;
  return em;
}

/**
 * How many tiles a row holds so the widest price fits whole (never cut): `columns` (4 monthly,
 * 3 once), else half of it, else one per row. `width` is the grid's width (null before it is
 * measured: then large text or long prices start at two).
 */
export function amountColumns(
  columns: number,
  width: number | null,
  labels: readonly string[],
  fontScale: number,
): number {
  const scale = Math.max(fontScale, 1);
  const em = Math.max(0, ...labels.map(priceEm));
  if (width === null) return scale > 1.3 || em > 4 ? Math.min(2, columns) : columns;
  const need = em * typography.heading.fontSize * scale + TILE_EXTRA;
  const options = [columns, Math.ceil(columns / 2), 1].filter((c, i, all) => all.indexOf(c) === i);
  return options.find((c) => (width - (c - 1) * GAP) / c >= need) ?? 1;
}

/** The amount tiles: one radio each, with the store's short price; "Your plan" under the running one. */
export function AmountGrid({
  offers,
  selected,
  current,
  columns,
  onSelect,
}: {
  offers: readonly SupportOffer[];
  selected: number;
  /** The running plan's amount, marked "Your plan". */
  current: number | null;
  /** Columns when the prices fit (4 monthly, 3 once). */
  columns: number;
  onSelect: (amount: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState<number | null>(null);
  // Long store prices ("AMD 195,000") and large text get fewer, wider tiles.
  const perRow = amountColumns(
    columns,
    width,
    offers.map((o) => o.label),
    fontScale,
  );
  const tileWidth = width === null ? undefined : (width - (perRow - 1) * GAP) / perRow;
  const measure = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('support.amounts')}
      style={styles.grid}
      onLayout={measure}
      testID="support-amounts"
    >
      {offers.map((offer) => {
        const on = offer.amount === selected;
        const mine = offer.amount === current;
        return (
          <Pressable3D
            key={offer.amount}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={mine ? `${offer.label}, ${t('support.yourPlan')}` : offer.label}
            onPress={() => onSelect(offer.amount)}
            faceColor={on ? colors.primarySoft : colors.surface}
            edgeColor={on ? colors.primaryEdge : colors.edge}
            borderColor={on ? colors.primary : colors.border}
            radius={radius.m}
            style={
              tileWidth === undefined
                ? { flexBasis: `${Math.floor(100 / perRow) - 3}%`, flexGrow: 1 }
                : { width: tileWidth }
            }
            faceStyle={styles.tile}
          >
            <Text variant="heading" align="center" color={on ? 'primaryText' : 'text'}>
              {offer.label}
            </Text>
            {mine ? (
              <Text variant="caption" align="center" color="textMuted">
                {t('support.yourPlan')}
              </Text>
            ) : null}
          </Pressable3D>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  switch: { flexDirection: 'row', borderRadius: radius.m, padding: spacing.xs, gap: spacing.xs },
  segment: {
    flex: 1,
    minHeight: sizes.touchTarget,
    justifyContent: 'center',
    borderRadius: radius.m,
    paddingHorizontal: spacing.s,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: {
    minHeight: sizes.touchTarget + spacing.m,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.s,
  },
});
