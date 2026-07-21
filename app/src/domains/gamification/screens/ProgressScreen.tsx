import { StyleSheet, Text, View } from 'react-native';

export default function ProgressScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Progress</Text>
      <Text style={styles.body}>Level/XP, streaks, and the badge case land in a later phase.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FEFBE8' },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.7 },
});
