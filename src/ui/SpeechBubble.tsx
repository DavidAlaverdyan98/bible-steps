import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useTheme } from './theme';
import { borderWidth, radius, spacing } from './tokens';

const TAIL = 14;

/** The hero's line: real text, announced politely when it changes. */
export function SpeechBubble({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      <View
        style={[styles.bubble, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <Text variant="label" accessibilityLiveRegion="polite">
          {text}
        </Text>
      </View>
      <View
        style={[styles.tail, { backgroundColor: colors.surface, borderColor: colors.border }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center', paddingBottom: TAIL / 2 },
  bubble: {
    borderWidth: borderWidth.thin,
    borderRadius: radius.m,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.m,
    zIndex: 1,
  },
  tail: {
    position: 'absolute',
    bottom: 0,
    width: TAIL,
    height: TAIL,
    borderRightWidth: borderWidth.thin,
    borderBottomWidth: borderWidth.thin,
    transform: [{ rotate: '45deg' }],
    zIndex: 2,
  },
});
