import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { localDate } from '@/domain/time.ts';
import { weekLamps } from '@/domain/week.ts';
import { ListItem } from '@/ui/ListItem';
import { SceneCard } from '@/ui/SceneCard';
import { useRoadColors } from '@/ui/theme';
import { spacing } from '@/ui/tokens';

import { MyCoursesCard } from '../me/MyCoursesCard';
import { ProfileRow } from '../me/ProfileRow';
import { StatTiles } from '../me/StatTiles';
import { StreakWeekCard } from '../me/StreakWeekCard';
import { Section } from './GallerySections';

// A fixed week (Sunday 20 December 2026 is "today"): lit every day but Wednesday.
const week = weekLamps(localDate('2026-12-20'), (d) => d !== localDate('2026-12-16'));

/** S10's parts with sample values, on the scene background of the gallery's theme. */
export function MeSample() {
  const { t } = useTranslation();
  const c = useRoadColors();
  const noop = () => {};
  return (
    <Section name="ProfileRow · StreakWeekCard · StatTiles · MyCoursesCard · SceneCard · ListItem value">
      <View style={{ backgroundColor: c.sky, padding: spacing.l, gap: spacing.l }}>
        <ProfileRow
          username="david"
          avatarId="sunrise"
          firstDay={localDate('2026-12-02')}
          onEdit={noop}
        />
        <StreakWeekCard streak={7} week={week} />
        <StreakWeekCard streak={0} week={weekLamps(localDate('2026-12-16'), () => false)} />
        <StatTiles totals={{ lessons: 23, minutes: 146, bestStreak: 12, firstDay: null }} />
        <StatTiles totals={{ lessons: 2, minutes: null, bestStreak: 1, firstDay: null }} />
        <MyCoursesCard
          courses={[
            { courseId: 'simple-bible', title: t('dev.sampleCourse'), done: 7, total: 15 },
            { courseId: 'deeper-bible', title: t('dev.sampleLevel'), done: 1, total: 5 },
          ]}
        />
        <SceneCard>
          <ListItem title={t('me.goal')} value={t('me.goalShort', { count: 10 })} onPress={noop} />
          <ListItem title={t('me.allSettings')} onPress={noop} />
        </SceneCard>
      </View>
    </Section>
  );
}
