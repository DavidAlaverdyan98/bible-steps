import { StyleSheet, Text, View } from 'react-native';

/** Temporary Home until Task 1.7. "Bible Steps" is the app's name in every language. */
export function HomePlaceholder() {
  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Bible Steps
      </Text>
    </View>
  );
}

// Plain sizes until src/ui/tokens.ts exists (Task 1.2).
const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '700' },
});
