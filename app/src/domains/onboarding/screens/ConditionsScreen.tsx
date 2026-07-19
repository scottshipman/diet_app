import { StyleSheet, Text, View } from 'react-native';

export default function ConditionsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Conditions</Text>
      <Text style={styles.body}>Condition picker (7-condition MVP library) lands in Phase 2.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.7 },
});
