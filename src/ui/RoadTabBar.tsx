import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from './Text';
import { useRoadColors } from './theme';
import { fitTabs } from './tabFit';
import { fontFamily, roadSizes, sizes, spacing, typography } from './tokens';

function TabIcon({ name, color }: { name: string; color: string }) {
  if (name === 'index')
    return (
      <Svg width={sizes.icon} height={sizes.icon} viewBox="0 0 24 24" accessible={false}>
        <Path
          d="M2 19h5v-5h5V9h5V4h5"
          stroke={color}
          strokeWidth={2}
          fill="none"
          strokeLinejoin="round"
        />
      </Svg>
    );
  const icon =
    name === 'courses' ? 'book-outline' : name === 'friends' ? 'people-outline' : 'person-outline';
  return <Ionicons name={icon} color={color} size={sizes.icon} accessible={false} />;
}

type RoadTabBarProps = Pick<BottomTabBarProps, 'state' | 'insets' | 'navigateToTab'> & {
  descriptors: Record<string, { options: { title?: string } }>;
  emitter: Pick<BottomTabBarProps['emitter'], 'emit'>;
};

const caption = typography.caption;
const maxScale = roadSizes.tabLabelMaxFontScale;

/**
 * S05, D85, D94: follows the theme (night footer in dark mode, white footer in light mode) and keeps
 * Expo Router's press events. Every label stays on one line: each tab is as wide as its icon or
 * label needs, the free space is shared equally, and if the labels don't fit, all of them shrink
 * together. Labels are measured as drawn (bold, the phone's text size up to 130%).
 */
export function RoadTabBar({
  state,
  descriptors,
  insets,
  emitter,
  navigateToTab,
}: RoadTabBarProps) {
  const c = useRoadColors();
  const window = useWindowDimensions();
  const [barWidth, setBarWidth] = useState<number | null>(null);
  // Measured one-line widths by label text, so switching back to a language needs no new pass.
  const [measured, setMeasured] = useState<Record<string, number>>({});
  const labels = state.routes.map((route) => descriptors[route.key]?.options.title ?? '');
  const widths = labels.map((label) => measured[label]);
  const ready = widths.every((w) => w !== undefined);
  const fit = fitTabs({
    available: (barWidth ?? window.width) - insets.left - insets.right,
    labelWidths: widths.map((w) => w ?? 0),
    minContent: Math.max(roadSizes.tabPillWidth, sizes.touchTarget),
    padding: spacing.xs,
    slack: roadSizes.tabLabelSlack,
  });
  // The label row's height ignores the fit and the language, so the bar never changes height.
  const labelHeight = Math.ceil(caption.lineHeight * Math.min(window.fontScale, maxScale));
  return (
    <View
      testID="road-tabs"
      accessibilityRole="tablist"
      onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
      style={[
        styles.bar,
        { backgroundColor: c.tabBar, borderTopColor: c.border },
        { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      {/* Hidden copies of the labels, unconstrained and bold: their real one-line widths. */}
      <View
        style={styles.measure}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {labels.map((label, index) => (
          <Text
            key={`${index}-${label}`}
            testID="tab-label-measure"
            variant="caption"
            maxFontSizeMultiplier={maxScale}
            style={styles.selected}
            onLayout={(e) => {
              const width = e.nativeEvent.layout.width;
              setMeasured((m) => (m[label] === width ? m : { ...m, [label]: width }));
            }}
          >
            {label}
          </Text>
        ))}
      </View>
      {state.routes.map((route, index) => {
        const selected = index === state.index;
        const color = selected ? c.tabActive : c.tabMuted;
        const label = labels[index];
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            style={({ pressed }) => [
              styles.tab,
              ready ? { width: fit.widths[index] } : styles.waiting,
              pressed && styles.pressed,
            ]}
            onPress={() => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!selected && !event.defaultPrevented) navigateToTab(route.key);
            }}
            onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
          >
            {/* Every tab holds the same pill; only the selected one is coloured. */}
            <View
              testID={selected ? 'tab-pill' : 'tab-pill-slot'}
              style={[styles.pill, selected && { backgroundColor: c.tabPill }]}
            >
              <TabIcon name={route.name} color={color} />
            </View>
            <View testID="tab-label-row" style={[styles.labelRow, { height: labelHeight }]}>
              <Text
                variant="caption"
                align="center"
                color={{ value: color }}
                maxFontSizeMultiplier={maxScale}
                style={[
                  {
                    fontSize: caption.fontSize * fit.scale,
                    lineHeight: caption.lineHeight * fit.scale,
                  },
                  selected && styles.selected,
                  !ready && styles.hidden,
                ]}
              >
                {label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
  },
  // D94: each tab's width comes from fitTabs (its icon or label, plus an equal share of the free
  // space), never four equal widths: those wrapped "Դասընթացներ" onto two lines. The pill and the
  // touch target set the narrowest tab, so a pill is never squeezed or clipped.
  tab: {
    flexGrow: 0,
    flexShrink: 0,
    minWidth: sizes.touchTarget,
    minHeight: sizes.touchTarget,
    paddingVertical: spacing.m,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    gap: spacing.xs,
  },
  // Only until the labels are measured (the first frame): equal tabs, labels not yet shown.
  waiting: { flexGrow: 1, flexBasis: 0 },
  hidden: { opacity: 0 },
  labelRow: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  // Wide enough that no label wraps while it is measured; never seen or touched.
  measure: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 2000,
    alignItems: 'flex-start',
    opacity: 0,
  },
  selected: { fontFamily: fontFamily[800] },
  // The selected icon sits on a rounded pill (gold glow at night, light amber by day). Fixed size,
  // never shrunk, radius half its height: the same pill on every tab.
  pill: {
    width: roadSizes.tabPillWidth,
    height: roadSizes.tabPillHeight,
    flexShrink: 0,
    borderRadius: roadSizes.tabPillHeight / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
