import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { daysUntil, isActiveSupporter } from '@/domain/support.ts';
import { formatLongDate, formatPrice } from '@/i18n/format';
import { today } from '@/lib/clock';
import { useContentLanguage } from '@/state/selectors';
import { lampStyle, type LampStyleId } from '@/ui/hero/lampStyles';
import { IconButton } from '@/ui/IconButton';
import { ListItem } from '@/ui/ListItem';
import { SceneCard } from '@/ui/SceneCard';
import { Screen } from '@/ui/Screen';
import { SupporterBadge } from '@/ui/SupporterBadge';
import { Text } from '@/ui/Text';
import { TextLink } from '@/ui/TextLink';
import { useRoadColors } from '@/ui/theme';
import { spacing } from '@/ui/tokens';

import { LampCard, NextLampTile } from './LampCards';
import type { SupportInfo } from './supportSource';

export type MyLampsScreenProps = {
  info: SupportInfo;
  /** The lamp the hero wears now. */
  inUse: LampStyleId;
  onChoose: (lamp: LampStyleId) => void;
  /** Saves "Show my badge to others" on the server; false if it couldn't (the switch goes back). */
  onBadgeVisible: (visible: boolean) => Promise<boolean>;
  /** "Manage or cancel": the plan's page in the store it was bought in; false if it couldn't open. */
  onManage: () => Promise<boolean>;
  /** The plan runs through the other store: its name (said instead of a link that can't work here). */
  otherStoreName: string | null;
  onBack: () => void;
};

/** Above this text size the cards stack in one column so names don't break mid-word. */
const ONE_COLUMN_FONT_SCALE = 1.5;

/**
 * D92, My lamps (docs/sketches/support/screens/MyLamps*.png): collected lamps, the one in use and
 * the next lamp. Active supporters (also cancelled, still in the paid period) also get the badge
 * switch, their plan and "Manage or cancel". When support has ended, the lamps stay and can still
 * be chosen.
 */
export function MyLampsScreen({
  info,
  inUse,
  onChoose,
  onBadgeVisible,
  onManage,
  otherStoreName,
  onBack,
}: MyLampsScreenProps) {
  const { t } = useTranslation();
  const lang = useContentLanguage();
  const road = useRoadColors();
  const { fontScale } = useWindowDimensions();
  const cell = fontScale > ONE_COLUMN_FONT_SCALE ? styles.full : styles.half;
  const active = isActiveSupporter(info.status);
  // The switch moves at once; if saving fails it goes back and says so.
  const [pendingBadge, setPendingBadge] = useState<boolean | null>(null);
  const [badgeFailed, setBadgeFailed] = useState(false);
  const [manageFailed, setManageFailed] = useState(false);
  const manage = async () => {
    setManageFailed(false);
    setManageFailed(!(await onManage()));
  };
  const changeBadge = async (visible: boolean) => {
    setPendingBadge(visible);
    setBadgeFailed(false);
    const saved = await onBadgeVisible(visible);
    setPendingBadge(null);
    setBadgeFailed(!saved);
  };
  const lamps: { id: LampStyleId; note: string }[] = [
    { id: 'original', note: t('support.alwaysYours') },
    ...info.collected.map((id, i) => ({
      id,
      note:
        active && i === info.collected.length - 1
          ? t('support.newThisMonth')
          : t('support.month', { month: i + 1 }),
    })),
  ];
  const next = info.nextLampOn
    ? {
        title: t('support.nextLamp'),
        when: t('support.inDays', { count: daysUntil(info.nextLampOn, today()) }),
      }
    : info.endsOn
      ? { title: t('support.supportEnds'), when: formatLongDate(info.endsOn, lang) }
      : null;

  return (
    <Screen scroll background={road.sky}>
      <View style={styles.top}>
        <IconButton icon="arrow-back" label={t('me.back')} onPress={onBack} />
        <Text variant="title" accessibilityRole="header" style={styles.title}>
          {t('support.myLamps')}
        </Text>
      </View>
      <View style={styles.grid} accessibilityRole="radiogroup">
        {lamps.map(({ id, note }) => (
          <LampCard
            key={id}
            lampId={id}
            name={lampStyle(id).name[lang]}
            note={note}
            inUse={id === inUse}
            onPress={() => onChoose(id)}
            style={cell}
          />
        ))}
      </View>
      <View style={styles.grid}>
        {active && next ? <NextLampTile title={next.title} when={next.when} style={cell} /> : null}
        <View style={[cell, styles.note]}>
          <Text variant="label">{t('support.flameNote')}</Text>
          <Text variant="caption" color="textMuted">
            {t('support.keptNote')}
          </Text>
        </View>
      </View>
      {active ? (
        <>
          <SceneCard>
            <View style={styles.badgeRow}>
              <SupporterBadge size="s" />
              <View style={styles.title}>
                <ListItem
                  title={t('support.showBadge')}
                  subtitle={t('support.showBadgeNote')}
                  toggle={{
                    value: pendingBadge ?? info.badgeVisible,
                    onChange: (v) => void changeBadge(v),
                  }}
                />
              </View>
            </View>
            {badgeFailed ? (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" color="errorText">
                {t('support.badgeSaveFailed')}
              </Text>
            ) : null}
          </SceneCard>
          {info.plan ? (
            <View style={styles.plan}>
              {/* Decorative: the line itself says "Supporter". */}
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <SupporterBadge />
              </View>
              <Text variant="label" color="textMuted">
                {t('support.plan', {
                  price: formatPrice(info.plan.amount, info.plan.currency, lang),
                })}
              </Text>
            </View>
          ) : null}
          <TextLink label={t('support.manage')} onPress={() => void manage()} />
          {manageFailed ? (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              color="errorText"
              align="center"
            >
              {t('support.manageFailed')}
            </Text>
          ) : null}
          {otherStoreName ? (
            <Text variant="caption" color="textMuted" align="center">
              {t('support.manageOtherStore', { store: otherStoreName })}
            </Text>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  title: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.m },
  half: { flexBasis: '47%' },
  full: { flexBasis: '100%' },
  note: { justifyContent: 'center', gap: spacing.s, padding: spacing.s },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.s },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.s,
    flexWrap: 'wrap',
  },
});
