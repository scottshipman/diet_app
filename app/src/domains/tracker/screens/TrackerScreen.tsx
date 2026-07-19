import { StyleSheet, Text, View } from 'react-native';

export default function TrackerScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Tracker</Text>
      <Text style={styles.body}>Running summary panel and food logging land in Phase 5.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.7 },
});
