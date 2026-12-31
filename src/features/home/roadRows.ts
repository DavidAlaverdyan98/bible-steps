import type { Course } from '@/content/schema';
import type { ManifestEntry } from '@/content/packFormat';
import type { Lang } from '@/domain/types.ts';
import type { LessonWithState } from '@/state/selectors';

import { roadStops, type RoadStop } from './roadGeometry';
import type { LampState } from './RoadLamp';

export type RoadHeading = {
  kind: 'level';
  key: string;
  level: number;
  title: string;
  lit: number;
  /** Lessons in the level (0 while its pack is not downloaded). */
  total: number;
  next: number | undefined;
  complete: boolean;
  waiting: boolean;
};
export type RoadRow =
  | RoadHeading
  | {
      kind: 'lamp';
      key: string;
      item: LessonWithState;
      number: number;
      last: boolean;
      state: LampState;
      stop: RoadStop;
      behind: boolean;
      ahead: boolean;
    };

/**
 * Use the existing ordered D16/D41 states. Only Continue's first choice gets the hero. Levels after
 * the first unfinished one stay hidden (S05), unless `showAll` (D95: development builds only).
 */
export function roadRows(
  course: Course,
  lang: Lang,
  lessons: LessonWithState[],
  known: ManifestEntry[],
  width: number,
  height: number,
  showAll = false,
) {
  const titles = new Map<number, string>();
  const groups = new Map<number, LessonWithState[]>();
  for (const pack of known) {
    if (pack.course === course.id) {
      titles.set(pack.level, pack.title[lang]);
      groups.set(pack.level, []);
    }
  }
  for (const level of course.levels) titles.set(level.level, level.title[lang]);
  for (const item of lessons) {
    const level = item.entry.lesson.level;
    const group = groups.get(level);
    if (group) group.push(item);
    else groups.set(level, [item]);
  }

  const current = lessons.find((l) => l.state === 'current');
  const levels = [...groups.keys()].sort((a, b) => a - b);
  const rows: RoadRow[] = [];
  let reached = true;
  let hidden = false;
  levels.forEach((level, index) => {
    if (hidden) return;
    const group = groups.get(level)!;
    const stops = roadStops(group.length, width, height);
    let lit = 0;
    group.forEach((item, i) => {
      const state = item.state === 'current' && item !== current ? 'unlocked' : item.state;
      const behind = reached && state !== 'locked';
      if (state === 'done') lit++;
      if (state === 'current' || state === 'locked') reached = false;
      rows.push({
        kind: 'lamp',
        key: item.entry.lesson.id,
        item,
        number: i + 1,
        last: i === group.length - 1,
        state,
        stop: stops[i]!,
        behind,
        ahead: reached,
      });
    });
    hidden = !showAll && (!group.length || lit !== group.length);
    rows.push({
      kind: 'level',
      key: 'level:' + level,
      level,
      title: titles.get(level) ?? '',
      lit,
      total: group.length,
      next: levels[index + 1],
      complete: group.length > 0 && lit === group.length,
      waiting: !group.length,
    });
  });
  return rows.reverse();
}
