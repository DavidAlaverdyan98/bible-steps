import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { Course } from '@/content/schema';
import type { Lang } from '@/domain/types.ts';
import { usePacks } from '@/state/packs';
import type { LessonWithState } from '@/state/selectors';
import type { HeroMood } from '@/ui/hero/Hero';
import type { ScreenProps } from '@/ui/Screen';
import { maxFontSizeMultiplier, motion, roadSizes, sizes, spacing } from '@/ui/tokens';

import { RoadLamp } from './RoadLamp';
import { RoadLevel } from './RoadLevel';
import { roadRows, type RoadRow } from './roadRows';
import { useRevealRows } from './useRoadReveal';

const fade = FadeIn.duration(motion.progress);

export type CoursePathProps = {
  course: Course | undefined;
  lang: Lang;
  lessons: LessonWithState[];
  heroMood?: HeroMood;
  header: ReactElement;
  refresh?: ScreenProps['refresh'];
  onStone: (lesson: LessonWithState) => void;
  onOpen: (lessonId: string) => void;
};

const initialRows = 10;
const keyOf = (row: RoadRow) => row.key;

/** S04 and S05 share one scroll owner, including Home's pull to refresh. */
export function CoursePath({
  course,
  lang,
  lessons,
  heroMood = 'idle',
  header,
  refresh,
  onStone,
  onOpen,
}: CoursePathProps) {
  const known = usePacks((s) => s.known);
  const { fontScale, width: screenWidth } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const width = measured || Math.min(screenWidth, sizes.contentMaxWidth);
  const height = Math.ceil(roadSizes.row * Math.max(1, Math.min(fontScale, maxFontSizeMultiplier)));
  const allRows = useMemo(
    () => (course ? roadRows(course, lang, lessons, known, width, height) : []),
    [course, lang, lessons, known, width, height],
  );
  const { rows, rising, revealing, animate } = useRevealRows(course?.id, allRows);
  const list = useRef<FlatList<RoadRow>>(null);
  const [visible, setVisible] = useState<string | null>(null);
  const visibility = useCallback(
    ({ viewableItems }: { viewableItems: { item: RoadRow; key: string }[] }) => {
      setVisible(
        viewableItems.find(({ item }) => item.kind === 'lamp' && item.state === 'current')?.key ??
          null,
      );
    },
    [],
  );
  const target = useMemo(
    () => rows.findIndex((r) => r.kind === 'lamp' && r.state === 'current'),
    [rows],
  );
  useEffect(() => {
    if (!rising && !revealing) return;
    list.current?.scrollToIndex({
      index: rising ? 0 : Math.max(0, target),
      animated: animate,
      viewPosition: 0.5,
    });
  }, [rising, revealing, target, animate]);
  const positioned = useRef(false);
  const tries = useRef(0);
  const viewport = useRef(0);
  const position = () => {
    if (positioned.current || target < 0) return;
    positioned.current = true;
    list.current?.scrollToIndex({ index: target, animated: false, viewPosition: 0.8 });
  };
  return (
    <FlatList
      ref={list}
      data={rows}
      keyExtractor={keyOf}
      onLayout={({ nativeEvent: { layout } }) => {
        viewport.current = layout.height;
        setMeasured(layout.width);
      }}
      ListHeaderComponent={<View style={styles.header}>{header}</View>}
      refreshing={refresh?.refreshing ?? false}
      onRefresh={refresh?.onRefresh}
      initialNumToRender={initialRows}
      windowSize={5}
      maxToRenderPerBatch={8}
      onViewableItemsChanged={visibility}
      onContentSizeChange={(_, contentHeight) => {
        if (viewport.current > 0 && contentHeight > viewport.current) position();
      }}
      onScrollBeginDrag={() => {
        positioned.current = true;
      }}

      onScrollToIndexFailed={({ index, averageItemLength }) => {
        // Headings wrap with language and font scale. Jump near the requested
        // row, then refine once its real offset has been measured.
        list.current?.scrollToOffset({
          offset: Math.max(0, index * averageItemLength - viewport.current / 2),
          animated: false,
        });
        if (++tries.current <= 3) positioned.current = false;
      }}
      renderItem={({ item: row, index }) => (
        <Animated.View entering={animate && index <= target ? fade : undefined}>
          {row.kind === 'level' ? (
            <RoadLevel row={row} marker={index === 0} rising={rising} />
          ) : (
            <RoadLamp
              state={row.state}
              number={row.number}
              last={row.last}
              stop={row.stop}
              behind={row.behind}
              ahead={row.ahead}
              title={row.item.entry.lesson.title}
              height={height}
              width={width}
              visible={visible === row.key}
              mood={heroMood}
              onPress={() => (row.state === 'current' ? onOpen(row.key) : onStone(row.item))}
            />
          )}
        </Animated.View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.l, padding: spacing.l },
});
