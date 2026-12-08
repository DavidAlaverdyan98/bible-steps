import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from './theme';
import { sizes, spacing } from './tokens';

export type ScreenProps = {
  children: ReactNode;
  /** Scrolls when the content is taller than the screen (large text, Armenian). */
  scroll?: boolean;
  /** Sticks to the bottom, outside the scroll area: the screen's main button. */
  footer?: ReactNode;
};

/** Every screen: safe area, background, padding, at most 560 wide on tablets, keyboard-aware. */
export function Screen({ children, scroll = false, footer }: ScreenProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const padding = width >= sizes.tabletMinWidth ? sizes.screenPaddingTablet : sizes.screenPadding;
  const column = [styles.column, { paddingHorizontal: padding }];

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView contentContainerStyle={[column, styles.scrollContent]}>{children}</ScrollView>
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
