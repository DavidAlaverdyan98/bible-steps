import { useEffect, type ReactElement, type ReactNode, type RefObject } from 'react';
import {
  AccessibilityInfo,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Pressable,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import Animated, {
  FadeIn,
  ReduceMotion,
  SlideInDown,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from './theme';
import { borderWidth, motion, radius, sizes, spacing, springs, type Colors } from './tokens';

export type SheetTone = 'neutral' | 'success' | 'error';

export type SheetProps = {
  visible: boolean;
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
  neutral: { fill: 'surface', border: 'border' },
  success: { fill: 'successSoft', border: 'correctBorder' },
  error: { fill: 'errorSoft', border: 'answerBorder' },
};

const slideUp = SlideInDown.springify()
  .damping(springs.sheet.damping)
  .stiffness(springs.sheet.stiffness)
  .reduceMotion(ReduceMotion.Never);
const fadeIn = FadeIn.duration(motion.fade).reduceMotion(ReduceMotion.Never);

/** A bottom sheet for feedback and confirmations. Focus moves into it when it opens. */
export function Sheet({
  visible,
  tone = 'neutral',
  children,
  footer,
  edgeDecoration,
  listBody = false,
  onRequestClose,
  focusRef,
}: SheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!visible || !focusRef) return;
    const timer = setTimeout(() => {
      if (focusRef.current) AccessibilityInfo.sendAccessibilityEvent(focusRef.current, 'focus');
    }, motion.correct);
    return () => clearTimeout(timer);
  }, [visible, focusRef]);

  const look = tones[tone];
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onRequestClose}
      statusBarTranslucent
    >
      <View style={styles.fill}>
        <Pressable
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: edgeDecoration ? undefined : colors.scrim },
          ]}
          onPress={onRequestClose}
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
            entering={reduceMotion ? fadeIn : slideUp}
            accessibilityViewIsModal
            style={[
              styles.sheet,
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
    </Modal>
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
