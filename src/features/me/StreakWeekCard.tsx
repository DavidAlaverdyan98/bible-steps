import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { WeekLamp } from '@/domain/week.ts';
import { Hero, HERO_ASPECT } from '@/ui/hero/Hero';
import { SceneCard } from '@/ui/SceneCard';
import { ClayLamp } from '@/ui/StoneArtwork';
import { Text } from '@/ui/Text';
import { useRoadColors } from '@/ui/theme';
import { borderWidth, radius, roadSizes, sizes, spacing } from '@/ui/tokens';

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

const LABEL = {
  lit: 'me.weekLit',
  unlit: 'me.weekUnlit',
  today: 'me.weekToday',
  ahead: 'me.weekAhead',
} as const;

export type StreakWeekCardProps = { streak: number; week: WeekLamp[] };

/**
 * S10 (R10, D71, D87): the hero, the streak and this week's seven small clay lamps. Lit: a lesson
 * or Practice that day; today stays dashed until one is done. Kind words only, never a warning.
 */
export function StreakWeekCard({ streak, week }: StreakWeekCardProps) {
  const { t } = useTranslation();
  const c = useRoadColors();
  const doneToday = week.some((d) => d.isToday && d.state === 'lit');
  const line = doneToday ? 'me.streakLit' : streak > 0 ? 'me.streakKeep' : 'me.streakStart';
  return (
    <SceneCard>
      <View style={styles.top}>
        <View style={styles.hero} testID="streak-hero">
          <View style={styles.heroDrawing} testID="streak-hero-drawing">
            <Hero mood={doneToday ? 'happy' : 'idle'} size="streak" />
          </View>
        </View>
        <View
          accessible
          accessibilityRole="text"
          accessibilityLabel={t('me.streakLabel', { count: streak, line: t(line) })}
          style={styles.words}
        >
          <Text variant="title" color="streakText">
            {t('me.streakDays', { count: streak })}
          </Text>
          <Text color="textMuted">{t(line)}</Text>
        </View>
      </View>
      <View accessibilityRole="list" accessibilityLabel={t('me.week')} style={styles.week}>
        {week.map((day, i) => {
          const key = DAYS[i] ?? 'mon';
          return (
            <View
              key={day.date}
              accessible
              accessibilityRole="text"
              accessibilityLabel={t(LABEL[day.state], { day: t(`me.weekday.${key}`) })}
              testID={`week-${day.state}`}
              style={styles.day}
            >
              <View
                style={[
                  styles.lamp,
                  day.state === 'today' && [styles.today, { borderColor: c.gold }],
                  day.state === 'ahead' && styles.ahead,
                ]}
              >
                <ClayLamp lit={day.state === 'lit'} size="100%" />
              </View>
              <Text
                variant="caption"
                color="textMuted"
                align="center"
                style={styles.label}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {t(`me.weekdayShort.${key}`)}
              </Text>
            </View>
          );
        })}
      </View>
    </SceneCard>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.m },
  // The lamp is drawn bigger than the box it takes in the row: it spreads, centred, into its own
  // empty edges and the card's padding, so the words keep their width and the card its height.
  hero: { width: sizes.hero.road, height: sizes.hero.road * HERO_ASPECT },
  heroDrawing: {
    position: 'absolute',
    left: (sizes.hero.road - sizes.hero.streak) / 2,
    top: ((sizes.hero.road - sizes.hero.streak) * HERO_ASPECT) / 2,
    width: sizes.hero.streak,
    height: sizes.hero.streak * HERO_ASPECT,
  },
  words: { flex: 1, gap: spacing.xs },
  week: { flexDirection: 'row', flexWrap: 'nowrap' },
  day: { flex: 1, minWidth: 0, alignItems: 'center', gap: spacing.xs },
  label: { width: '100%' },
  lamp: {
    // The dashed ring and its padding must fit inside one seventh of the row.
    width: '100%',
    maxWidth: roadSizes.weekLamp + 2 * borderWidth.thin + spacing.xs,
    aspectRatio: 1,
    borderRadius: radius.m / 2,
    borderWidth: borderWidth.thin,
    borderColor: 'transparent',
    padding: spacing.xs / 2,
  },
  today: { borderStyle: 'dashed' },
  ahead: { opacity: 0.5 },
});
