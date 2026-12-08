import { StyleSheet, View } from 'react-native';

import { Button } from './Button';
import { Hero, type HeroMood } from './hero/Hero';
import { spacing } from './tokens';

export type EmptyStateProps = {
  line: string;
  mood?: HeroMood;
  action?: { label: string; onPress: () => void };
};

/** The hero, one line, and an optional button: empty lists and errors. */
export function EmptyState({ line, mood = 'idle', action }: EmptyStateProps) {
  return (
    <View style={styles.wrap}>
      <Hero mood={mood} size="l" say={line} />
      {action ? <Button label={action.label} onPress={action.onPress} variant="secondary" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing.xl, paddingVertical: spacing.xxl },
});
