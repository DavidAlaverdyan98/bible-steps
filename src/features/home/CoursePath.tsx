import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { Course } from '@/content/schema';
import type { Lang } from '@/domain/types.ts';
import { usePacks, useWaitingLevels } from '@/state/packs';
import type { LessonWithState } from '@/state/selectors';
import { Card } from '@/ui/Card';
import { Hero, type HeroMood } from '@/ui/hero/Hero';
import { LevelBanner } from '@/ui/LevelBanner';
import { PathStone } from '@/ui/PathStone';
import { Text } from '@/ui/Text';
import { courseColorId, spacing } from '@/ui/tokens';

export type CoursePathProps = {
  course: Course;
  lang: Lang;
  lessons: LessonWithState[];
  heroMood?: HeroMood;
  onStone: (lesson: LessonWithState) => void;
};

/** How far each stone sits from the centre, so the path zigzags gently (docs/design.md). */
const ZIGZAG = [0, 1, 0, -1];

/**
 * S05: a level banner, then the lessons as stepping stones; the hero stands by the next one. A
 * level that isn't downloaded yet says so (R22); it appears once its pack arrives.
 */
export function CoursePath({ course, lang, lessons, heroMood = 'idle', onStone }: CoursePathProps) {
  const { t } = useTranslation();
  const color = courseColorId(course.id);
  const levels = useMemo(() => [...new Set(lessons.map((l) => l.entry.lesson.level))], [lessons]);
  const waiting = useWaitingLevels(course.id, levels);
  const known = usePacks((s) => s.known);
  // A level added after this build has its title in the pack manifest (R22).
  const levelTitle = (level: number) =>
    course.levels.find((l) => l.level === level)?.title[lang] ??
    known.find((k) => k.course === course.id && k.level === level)?.title[lang] ??
    '';
  const nextId = lessons.find((l) => l.state === 'current')?.entry.lesson.id;
  return (
    <View style={styles.path}>
      {levels.map((level) => {
        const inLevel = lessons.filter((l) => l.entry.lesson.level === level);
        const title = levelTitle(level);
        return (
          <View key={level} style={styles.level}>
            <LevelBanner courseId={color} level={level} title={title} />
            {inLevel.map((item, i) => {
              const { lesson } = item.entry;
              // D41: only Continue's target gets the Start bubble and hero.
              const current = lesson.id === nextId;
              const state = item.state === 'current' && !current ? 'unlocked' : item.state;
              const shift = current ? 0 : (ZIGZAG[i % ZIGZAG.length] ?? 0) * spacing.xxxl;
              return (
                <View
                  key={lesson.id}
                  style={[styles.stoneRow, { transform: [{ translateX: shift }] }]}
                >
                  <PathStone
                    state={state}
                    courseId={color}
                    title={lesson.title}
                    milestone={i === inLevel.length - 1}
                    onPress={item.state === 'locked' ? undefined : () => onStone(item)}
                  />
                  {current ? <Hero mood={heroMood} size="m" /> : null}
                </View>
              );
            })}
          </View>
        );
      })}
      {waiting.map((level) => (
        <View key={level} style={styles.level}>
          <LevelBanner courseId={color} level={level} title={levelTitle(level)} />
          <Card>
            <Text align="center" color="textMuted">
              {t('path.notDownloaded')}
            </Text>
          </Card>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  path: { gap: spacing.xl },
  level: { gap: spacing.xl },
  stoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.s,
  },
});
