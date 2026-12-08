import { useEffect, type ReactNode, type RefObject } from 'react';
import {
  AccessibilityInfo,
  Modal,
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
  /** Android back, or a tap on the dimmed area. Leave out to make the sheet stay until acted on. */
  onRequestClose?: () => void;
  /** Where screen-reader focus goes when the sheet opens (the result line or Continue). */
  focusRef?: RefObject<HostInstance | null>;
};

const tones: Record<SheetTone, { fill: keyof Colors; border: keyof Colors }> = {
  neutral: { fill: 'surface', border: 'border' },
  success: { fill: 'successSoft', border: 'success' },
  error: { fill: 'errorSoft', border: 'error' },
};

const slideUp = SlideInDown.springify()
  .damping(springs.sheet.damping)
  .stiffness(springs.sheet.stiffness)
  .reduceMotion(ReduceMotion.Never);
const fadeIn = FadeIn.duration(motion.fade);

/** A bottom sheet for feedback and confirmations. Focus moves into it when it opens. */
export function Sheet({
  visible,
  tone = 'neutral',
  children,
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
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
          onPress={onRequestClose}
          accessible={false}
          importantForAccessibility="no"
        />
        <Animated.View
          entering={reduceMotion ? fadeIn : slideUp}
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: colors[look.fill],
              borderColor: colors[look.border],
              paddingBottom: spacing.l + insets.bottom,
            },
          ]}
        >
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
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
