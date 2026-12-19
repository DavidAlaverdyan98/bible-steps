import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from './Text';
import { fontFamily, roadColors, sizes, spacing } from './tokens';

// The night footer in both themes until the tab bar follows the theme too.
const c = roadColors.dark;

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

/** S05. Keep Expo Router's press events and allow the labels to grow and wrap. */
export function RoadTabBar({
  state,
  descriptors,
  insets,
  emitter,
  navigateToTab,
}: RoadTabBarProps) {
  return (
    <View
      testID="road-tabs"
      accessibilityRole="tablist"
      style={[
        styles.bar,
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
            <TabIcon name={route.name} color={color} />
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
    backgroundColor: c.tabBar,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.border,
    flexDirection: 'row',
  },
  tab: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: sizes.touchTarget,
    minHeight: sizes.touchTarget,
    paddingVertical: spacing.m,
    alignItems: 'center',
    gap: spacing.xs,
  },
  selected: { fontFamily: fontFamily[800] },
  pressed: { backgroundColor: c.panel },
});
