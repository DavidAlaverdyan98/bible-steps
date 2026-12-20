import { useEffect, type ReactElement, type ReactNode, type RefObject } from 'react';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  BackHandler,
  Platform,
  ScrollView,
  Pressable,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import Animated, {
  Easing,
  SlideOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SheetLayer, useSheetCovered } from './SheetHost';
import { useTheme } from './theme';
import { borderWidth, motion, radius, sizes, spacing, type Colors } from './tokens';

export type SheetTone =
  'info' | 'warning' | 'celebration' | 'danger' | 'neutral' | 'success' | 'error';

export type SheetProps = {
  visible: boolean;
  screen?: boolean;
  transparent?: boolean;
  dismissOnBackdrop?: boolean;
  tone?: SheetTone;
  children: ReactNode;
  footer?: ReactNode;
  /** S08: leave the exercise visible, with the hero straddling the top edge. */
  edgeDecoration?: ReactElement | null;
  /** A virtualized list supplies its own scroll container. */
  listBody?: boolean;
  /** Android back, or a tap on the dimmed area. Leave out to make the sheet stay until acted on. */
  onRequestClose?: () => void;
  /** Where screen-reader focus goes when the sheet opens (the result line or Continue). */
  focusRef?: RefObject<HostInstance | null>;
};

const tones: Record<SheetTone, { fill: keyof Colors; border: keyof Colors }> = {
  info: { fill: 'primarySoft', border: 'primary' },
  warning: { fill: 'warmSoft', border: 'streak' },
  celebration: { fill: 'warmSoft', border: 'gold' },
  danger: { fill: 'surface', border: 'answerBorder' },
  neutral: { fill: 'surface', border: 'border' },
  success: { fill: 'successSoft', border: 'correctBorder' },
  error: { fill: 'errorSoft', border: 'answerBorder' },
};

// Route panels leave with their screen. The host manages the exit of pop-ups over a screen.
const screenExit = SlideOutDown.duration(motion.sheetClose).easing(Easing.in(Easing.quad));

export function Sheet(props: SheetProps) {
  if (props.screen) return props.visible ? <Panel {...props} closing={false} /> : null;
  return (
    <SheetLayer
      visible={props.visible}
      render={(closing) => <Panel {...props} closing={closing} />}
    />
  );
}

function Panel({
  closing,
  screen,
  transparent,
  dismissOnBackdrop = true,
  tone = 'neutral',
  children,
  footer,
  edgeDecoration,
  listBody = false,
  onRequestClose,
  focusRef,
}: SheetProps & { closing: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const covered = useSheetCovered();

  const offset = useSharedValue(reduceMotion ? 0 : 1);
  useEffect(() => {
    if (reduceMotion) return;
    offset.set(
      withTiming(closing ? 1 : 0, {
        duration: closing ? motion.sheetClose : motion.sheetOpen,
        easing: closing ? Easing.in(Easing.quad) : Easing.out(Easing.cubic),
      }),
    );
  }, [offset, closing, reduceMotion]);
  const slide = useAnimatedStyle(() => ({
    transform: [
      { translateY: (offset.get() * 100 + '%') as `${number}%` },
      { translateY: offset.get() * sizes.feedbackOverhang },
    ],
  }));
  useEffect(() => {
    if (closing || screen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onRequestClose?.();
      return true;
    });
    return () => sub.remove();
  }, [closing, screen, onRequestClose]);
  useEffect(() => {
    if (closing || covered || !focusRef) return;
    const timer = setTimeout(
      () => {
        if (focusRef.current) AccessibilityInfo.sendAccessibilityEvent(focusRef.current, 'focus');
      },
      reduceMotion ? 0 : motion.sheetOpen,
    );
    return () => clearTimeout(timer);
  }, [closing, covered, focusRef, reduceMotion]);

  const look = tones[tone];
  return (
    <View style={[styles.fill, screen && { backgroundColor: colors.background }]}>
      <Pressable
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: transparent || screen ? undefined : colors.scrim },
        ]}
        onPress={dismissOnBackdrop && !screen ? onRequestClose : undefined}
        accessible={false}
        importantForAccessibility="no"
      />
      <KeyboardAvoidingView
        pointerEvents="box-none"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[
          styles.fill,
          {
            paddingTop: insets.top + (edgeDecoration ? sizes.feedbackOverhang : 0),
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        <Animated.View
          exiting={screen && !reduceMotion ? screenExit : undefined}
          onAccessibilityEscape={onRequestClose}
          accessibilityViewIsModal={!closing}
          style={[
            styles.sheet,
            !reduceMotion && slide,
            edgeDecoration && styles.decorated,
            {
              backgroundColor: colors[look.fill],
              borderColor: colors[look.border],
              paddingBottom: spacing.l + insets.bottom,
            },
          ]}
        >
          {edgeDecoration && (
            <View
              style={styles.decoration}
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {edgeDecoration}
            </View>
          )}
          {listBody ? (
            children
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              {children}
            </ScrollView>
          )}
          {footer}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: spacing.m },
  decoration: { position: 'absolute', top: -sizes.feedbackOverhang, left: spacing.l },
  decorated: { paddingTop: sizes.hero.m - sizes.feedbackOverhang },
  sheet: {
    maxHeight: '100%',
    flexShrink: 1,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderTopWidth: borderWidth.thin,
    padding: spacing.l,
    gap: spacing.m,
    width: '100%',
    maxWidth: sizes.contentMaxWidth,
    alignSelf: 'center',
  },
});
