import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { PurchaseKind } from '@/domain/supportPurchase.ts';
import { Pressable3D } from '@/ui/Pressable3D';
import { Text } from '@/ui/Text';
import { useRoadColors, useTheme } from '@/ui/theme';
import { radius, sizes, spacing } from '@/ui/tokens';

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

/** Above this text size the tiles go two to a row, so long prices still fit. */
const WIDE_FONT_SCALE = 1.3;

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
  /** Columns at normal text size (4 monthly, 3 once). */
  columns: number;
  onSelect: (amount: number) => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  // Long store prices ("AMD 195,000.00") and large text get wider tiles.
  const longest = Math.max(...offers.map((o) => o.label.length));
  const wide = fontScale > WIDE_FONT_SCALE || longest > 7;
  const perRow = wide ? Math.min(2, columns) : columns;
  const basis = `${Math.floor(100 / perRow) - 3}%` as const;
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('support.amounts')}
      style={styles.grid}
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
            style={{ flexBasis: basis, flexGrow: 1 }}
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

/** "More amounts ⌄" / "Fewer amounts ⌃". */
export function MoreToggle({ open, onPress }: { open: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(open ? 'support.fewerAmounts' : 'support.moreAmounts')}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={styles.more}
    >
      <Text variant="label" color="primaryText">
        {t(open ? 'support.fewerAmounts' : 'support.moreAmounts')}
      </Text>
      <Ionicons
        name={open ? 'chevron-up' : 'chevron-down'}
        size={sizes.icon}
        color={colors.primaryText}
      />
    </Pressable>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s },
  tile: {
    minHeight: sizes.touchTarget + spacing.m,
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.s,
  },
  more: {
    flexDirection: 'row',
    alignSelf: 'center',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.m,
  },
});
