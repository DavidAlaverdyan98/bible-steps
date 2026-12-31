import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { Course } from '@/content/schema';
import { useShowAllLevels } from '@/features/dev/allLevels';
import type { Lang } from '@/domain/types.ts';
import { usePacks } from '@/state/packs';
import type { LessonWithState } from '@/state/selectors';
import type { HeroMood } from '@/ui/hero/Hero';
import type { ScreenProps } from '@/ui/Screen';
import { useRoadColors } from '@/ui/theme';
import { maxFontSizeMultiplier, motion, roadSizes, sizes, spacing } from '@/ui/tokens';

import { RoadLamp } from './RoadLamp';
import { RoadLevel } from './RoadLevel';
import { RoadStart, SkyFade } from './RoadPieces';
import { roadWidth } from './roadGeometry';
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

/**
 * Only the top banner and header wrap. All lamps up to the target have equal height. The road
 * ends at the first lesson, so a lamp near the bottom stops short of the centre: never scroll
 * past the end of the content (iOS would leave empty sky until the next touch).
 */
export function roadOffset(
  index: number,
  viewport: number,
  height: number,
  header: number,
  banner: number,
  content: number,
) {
  if (index < 0 || !viewport || !header || !banner || !content) return null;
  const centre = index === 0 ? banner / 2 : banner + (index - 0.5) * height;
  return Math.max(0, Math.min(header + centre - viewport / 2, content - viewport));
}

/**
 * Below the first lesson: the road's rounded start and room above the tab bar, never a
 * half-screen gap.
 */
export const roadEnd = spacing.l + roadWidth.edge / 2 + spacing.xl;

/**
 * Android draws the refresh spinner over the list, 24 to 64 dp from its top. While it spins, the
 * header moves down by this much, so the spinner covers no text. iOS keeps it above the content.
 */
const refreshRoom = Platform.OS === 'android' ? spacing.xxxl + spacing.s : 0;

/** The road fades out under the course and streak pills. */
const fadeHeight = spacing.xl;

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
  const showAll = useShowAllLevels();
  const roadColors = useRoadColors();
  const { fontScale, width: screenWidth } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const width = measured || Math.min(screenWidth, sizes.contentMaxWidth);
  const height = Math.ceil(roadSizes.row * Math.max(1, Math.min(fontScale, maxFontSizeMultiplier)));
  const allRows = useMemo(
    () => (course ? roadRows(course, lang, lessons, known, width, height, showAll) : []),
    [course, lang, lessons, known, width, height, showAll],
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
  // Rows run from the last lesson down. D41's Continue still opens the first unfinished
  // lesson, even if a newly inserted lesson leaves several open.
  const target =
    rising || rows[0]?.kind !== 'level' || rows[0].waiting
      ? 0
      : rows.findIndex((r) => r.kind === 'lamp' && r.state !== 'locked');
  const [viewport, setViewport] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [content, setContent] = useState(0);
  const [top, setTop] = useState({ key: '', height: 0 });
  const first = rows[0]?.key;
  const dragged = useRef(false);
  const padding = Math.max(0, (viewport - height) / 2);
  const offset =
    first === top.key
      ? roadOffset(target, viewport, height, headerHeight, top.height, content)
      : null;
  const destination = rows[target]?.key;
  const last = useRef<{ destination: string | undefined; offset: number } | null>(null);
  useEffect(() => {
    if (rising || revealing) dragged.current = false;
    if (dragged.current || offset === null) return;
    if (last.current?.destination === destination && last.current?.offset === offset) return;
    last.current = { destination, offset };
    list.current?.scrollToOffset({ offset, animated: animate });
  }, [destination, offset, rising, revealing, animate]);
  const bottom = rows[rows.length - 1];
  const spinning = refresh?.refreshing ?? false;
  return (
    <View style={styles.fill}>
      <FlatList
        ref={list}
        testID="course-road"
        data={rows}
        keyExtractor={keyOf}
        onLayout={({ nativeEvent: { layout } }) => {
          setViewport(layout.height);
          setMeasured(layout.width);
        }}
        onContentSizeChange={(_, contentHeight) => setContent(contentHeight)}
        ListHeaderComponent={
          <View
            testID="road-header"
            onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
            style={[
              styles.header,
              spinning && { paddingTop: spacing.l + refreshRoom },
              { minHeight: Math.max(0, padding - top.height) },
            ]}
          >
            {header}
          </View>
        }
        ListFooterComponent={
          rows.length ? (
            <View testID="road-end" style={{ height: roadEnd, backgroundColor: roadColors.sky }}>
              {bottom?.kind === 'lamp' ? (
                <RoadStart width={width} height={roadEnd} lit={bottom.behind} />
              ) : null}
            </View>
          ) : undefined
        }
        refreshing={spinning}
        onRefresh={refresh?.onRefresh}
        refreshControl={
          refresh ? (
            <RefreshControl
              refreshing={spinning}
              onRefresh={refresh.onRefresh}
              tintColor={roadColors.gold}
              colors={[roadColors.gold]}
              progressBackgroundColor={roadColors.panel}
            />
          ) : undefined
        }
        initialNumToRender={initialRows}
        windowSize={5}
        maxToRenderPerBatch={8}
        onViewableItemsChanged={visibility}
        onScrollBeginDrag={() => {
          dragged.current = true;
        }}
        renderItem={({ item: row, index }) => (
          <Animated.View
            testID={index === 0 ? 'road-banner' : undefined}
            onLayout={
              index === 0
                ? (e) => setTop({ key: row.key, height: e.nativeEvent.layout.height })
                : undefined
            }
            entering={animate && index <= target ? fade : undefined}
          >
            {row.kind === 'level' ? (
              <RoadLevel
                row={row}
                marker={index === 0}
                rising={rising}
                above={rows[index - 1]?.kind === 'lamp'}
              />
            ) : (
              <RoadLamp
                state={row.state}
                level={row.item.entry.lesson.level}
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
      <SkyFade height={fadeHeight} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { gap: spacing.l, padding: spacing.l },
});
