import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from './Text';
import { useRoadColors } from './theme';
import { fontFamily, roadSizes, sizes, spacing } from './tokens';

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

/**
 * S05, D85: follows the theme (night footer in dark mode, white footer in light mode). Keep Expo
 * Router's press events and allow the labels to grow and wrap.
 */
export function RoadTabBar({
  state,
  descriptors,
  insets,
  emitter,
  navigateToTab,
}: RoadTabBarProps) {
  const c = useRoadColors();
  return (
    <View
      testID="road-tabs"
      accessibilityRole="tablist"
      style={[
        styles.bar,
        { backgroundColor: c.tabBar, borderTopColor: c.border },
        { paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right },
      ]}
    >
      {state.routes.map((route, index) => {
        const selected = index === state.index;
        const color = selected ? c.tabActive : c.tabMuted;
        const label = descriptors[route.key]?.options.title;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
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
            <Text
              variant="caption"
              align="center"
              color={{ value: color }}
              style={selected ? styles.selected : undefined}
            >
              {label}
            </Text>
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
  // Four equal shares of the bar (basis 0), never sized by their labels. With the label's width as
  // the basis, a long label ("Դասընթացներ") squeezed the other tabs below the pill's width, and
  // Android clipped the pill's round ends: a square behind "Սովորել", a pill behind "Ես".
  tab: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: sizes.touchTarget,
    minHeight: sizes.touchTarget,
    paddingVertical: spacing.m,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    gap: spacing.xs,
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
