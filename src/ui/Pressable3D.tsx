import type { ReactNode, Ref } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type HostInstance,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { borderWidth, edgeDepth, motion } from './tokens';

export type Pressable3DProps = Omit<PressableProps, 'children' | 'style'> & {
  children: ReactNode;
  faceColor: string;
  /** The 3D bottom edge; `null` draws none (disabled, ghost). */
  edgeColor: string | null;
  borderColor?: string;
  radius: number;
  faceStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  /** The pressable itself, e.g. to move screen-reader focus to it. */
  ref?: Ref<HostInstance>;
};

/**
 * A surface that sits on a 4 px edge and drops onto it when pressed, like a physical key
 * (docs/design.md, "Shape and depth"). Shared by Button, Card and OptionCard.
 */
export function Pressable3D({
  children,
  faceColor,
  edgeColor,
  borderColor,
  radius,
  faceStyle,
  style,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Pressable3DProps) {
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(0);
  const faceMotion = useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
  const duration = reduceMotion ? 0 : motion.press;

  return (
    <Pressable
      disabled={disabled}
      onPressIn={(e) => {
        offset.set(withTiming(edgeDepth, { duration }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        offset.set(withTiming(0, { duration }));
        onPressOut?.(e);
      }}
      style={[styles.container, style]}
      {...rest}
    >
      {edgeColor !== null && (
        <View
          style={[
            StyleSheet.absoluteFill,
            { top: edgeDepth, backgroundColor: edgeColor, borderRadius: radius },
          ]}
        />
      )}
      <Animated.View
        style={[
          {
            backgroundColor: faceColor,
            borderRadius: radius,
            borderWidth: borderColor ? borderWidth.thin : 0,
            borderColor,
          },
          faceStyle,
          faceMotion,
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { paddingBottom: edgeDepth },
});
