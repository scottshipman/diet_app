import { StyleSheet, Text, View } from 'react-native';

/**
 * No in-body "Progress" title (owner-requested 2026-07-22, applied to all
 * 5 tab screens) — the native tab header above already shows it, so a
 * second one here was pure redundancy costing vertical space.
 */
export default function ProgressScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.body}>Level/XP, streaks, and the badge case land in a later phase.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FEFBE8' },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.7 },
});
