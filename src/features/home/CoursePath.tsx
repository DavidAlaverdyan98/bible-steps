import { StyleSheet, View } from 'react-native';

import type { Course } from '@/content/schema';
import type { Lang } from '@/domain/types.ts';
import type { LessonWithState } from '@/state/selectors';
import { Hero } from '@/ui/hero/Hero';
import { LevelBanner } from '@/ui/LevelBanner';
import { PathStone } from '@/ui/PathStone';
import { courseColorId, spacing } from '@/ui/tokens';

export type CoursePathProps = {
  course: Course;
  lang: Lang;
  lessons: LessonWithState[];
  onStone: (lesson: LessonWithState) => void;
};

/** How far each stone sits from the centre, so the path zigzags gently (docs/design.md). */
const ZIGZAG = [0, 1, 0, -1];

/** S05: a level banner, then the lessons as stepping stones; the hero stands by the next one. */
export function CoursePath({ course, lang, lessons, onStone }: CoursePathProps) {
  const color = courseColorId(course.id);
  const levels = [...new Set(lessons.map((l) => l.entry.lesson.level))];
  const nextId = lessons.find((l) => l.state === 'current')?.entry.lesson.id;
  return (
    <View style={styles.path}>
      {levels.map((level) => {
        const inLevel = lessons.filter((l) => l.entry.lesson.level === level);
        const title = course.levels.find((l) => l.level === level)?.title[lang] ?? '';
        return (
          <View key={level} style={styles.level}>
            <LevelBanner courseId={color} level={level} title={title} />
            {inLevel.map((item, i) => {
              const { lesson } = item.entry;
              const shift = (ZIGZAG[i % ZIGZAG.length] ?? 0) * spacing.xxxl;
              return (
                <View
                  key={lesson.id}
                  style={[styles.stoneRow, { transform: [{ translateX: shift }] }]}
                >
                  <PathStone
                    state={item.state}
                    courseId={color}
                    title={lesson.title}
                    milestone={i === inLevel.length - 1}
                    onPress={item.state === 'locked' ? undefined : () => onStone(item)}
                  />
                  {lesson.id === nextId ? <Hero mood="idle" size="m" /> : null}
                </View>
              );
            })}
          </View>
        );
      })}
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
