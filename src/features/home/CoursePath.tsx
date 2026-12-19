import { useCallback, useMemo, useRef, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Course } from '@/content/schema';
import type { Lang } from '@/domain/types.ts';
import { usePacks } from '@/state/packs';
import type { LessonWithState } from '@/state/selectors';
import type { HeroMood } from '@/ui/hero/Hero';
import type { ScreenProps } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { maxFontSizeMultiplier, roadColors as c, roadSizes, sizes, spacing } from '@/ui/tokens';

import { Sunrise } from './RoadArtwork';
import { RoadLamp } from './RoadLamp';
import { roadRows, type RoadRow, type RoadHeading } from './roadRows';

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

function Heading({ row }: { row: RoadHeading }) {
  const { t } = useTranslation();
  return (
    <View style={styles.level}>
      <Text variant="heading" color={{ value: c.text }} accessibilityRole="header">
        {t('ui.level', { number: row.level })} · {row.title}
      </Text>
      {row.waiting ? (
        <Text color={{ value: c.muted }}>{t('path.notDownloaded')}</Text>
      ) : (
        <>
          <Text variant="label" color={{ value: c.gold }}>
            {t('ui.level', { number: row.next ?? row.level })}
          </Text>
          <Sunrise lit={row.complete} />
        </>
      )}
    </View>
  );
}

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
  const rows = useMemo(
    () => (course ? roadRows(course, lang, lessons, known, width, height) : []),
    [course, lang, lessons, known, width, height],
  );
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
  const target = rows.findIndex((r) => r.kind === 'lamp' && r.state === 'current');
  const positioned = useRef(false);
  const tries = useRef(0);
  const position = () => {
    if (positioned.current || target < initialRows) return;
    positioned.current = true;
    list.current?.scrollToIndex({ index: target, animated: false, viewPosition: 0.65 });
  };
  return (
    <FlatList
      ref={list}
      data={rows}
      keyExtractor={keyOf}
      onLayout={(event) => setMeasured(event.nativeEvent.layout.width)}
      ListHeaderComponent={<View style={styles.header}>{header}</View>}
      refreshing={refresh?.refreshing ?? false}
      onRefresh={refresh?.onRefresh}
      initialNumToRender={initialRows}
      windowSize={5}
      maxToRenderPerBatch={8}
      onViewableItemsChanged={visibility}
      onContentSizeChange={position}
      onScrollBeginDrag={() => {
        positioned.current = true;
      }}
      onMomentumScrollEnd={position}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        // Headings wrap with language and font scale. Jump near the requested
        // row, then refine once its real offset has been measured.
        list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
        if (++tries.current <= 3) positioned.current = false;
      }}
      renderItem={({ item: row }) =>
        row.kind === 'level' ? (
          <Heading row={row} />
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
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.l, padding: spacing.l },
  level: { alignItems: 'center', backgroundColor: c.sky, paddingTop: spacing.l, gap: spacing.s },
});
