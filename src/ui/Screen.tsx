import type { ReactNode, Ref } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from './theme';
import { sizes, spacing } from './tokens';

export type ScreenProps = {
  children: ReactNode;
  /** Let a full-width list manage its own horizontal padding. */
  fullBleed?: boolean;
  /** The tab bar below this screen already owns the bottom inset. */
  aboveTabs?: boolean;
  /** Scrolls when the content is taller than the screen (large text, Armenian). */
  scroll?: boolean;
  /** Sticks to the bottom, outside the scroll area: the screen's main button. */
  footer?: ReactNode;
  /** With `scroll`: pull down to refresh (Home syncs). */
  refresh?: { refreshing: boolean; onRefresh: () => void };
  /** A scene colour instead of the theme's background (the road, S05). */
  background?: string;
  /** With `scroll`: the scroll view, to scroll it from code (S08 keeps the answers in view). */
  scrollRef?: Ref<ScrollViewInstance>;
  /** With `scroll`: the scroll position, as it changes. */
  onScroll?: (y: number) => void;
};

/** Every screen: safe area, background, padding, at most 560 wide on tablets, keyboard-aware. */
export function Screen({
  children,
  fullBleed = false,
  aboveTabs = false,
  scroll = false,
  footer,
  refresh,
  background,
  scrollRef,
  onScroll,
}: ScreenProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const padding = width >= sizes.tabletMinWidth ? sizes.screenPaddingTablet : sizes.screenPadding;
  const column = [styles.column, { paddingHorizontal: fullBleed ? 0 : padding }];

  return (
    <SafeAreaView
      edges={aboveTabs ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}
      style={[styles.fill, { backgroundColor: background ?? colors.background }]}
    >
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            ref={scrollRef}
            onScroll={onScroll && ((e) => onScroll(e.nativeEvent.contentOffset.y))}
            scrollEventThrottle={onScroll ? 16 : undefined}
            contentContainerStyle={[column, styles.scrollContent]}
            refreshControl={
              refresh ? (
                <RefreshControl
                  refreshing={refresh.refreshing}
                  onRefresh={refresh.onRefresh}
                  tintColor={colors.primaryText}
                  colors={[colors.primaryText]}
                />
              ) : undefined
            }
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[column, styles.fill]}>{children}</View>
        )}
        {footer ? <View style={[column, styles.footer]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { width: '100%', maxWidth: sizes.contentMaxWidth, alignSelf: 'center' },
  scrollContent: { paddingVertical: spacing.l, gap: spacing.l },
  footer: { paddingVertical: spacing.m },
});
