import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { RootStackScreenProps } from '../../../navigation/types';

type Props = RootStackScreenProps<'Onboarding'>;

export default function OnboardingScreen({ navigation }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Onboarding</Text>
      <Text style={styles.body}>Condition + symptom capture lands in Phase 2.</Text>
      <Pressable style={styles.link} onPress={() => navigation.replace('Main')}>
        <Text style={styles.linkText}>Enter app</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.7 },
  link: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#F1F5F1' },
  linkText: { fontSize: 16 },
});
