import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OnboardingStackScreenProps } from '../../../navigation/types';

type Props = OnboardingStackScreenProps<'Welcome'>;

/** Value framing per the design guide §1.1, step 1 — no data entry here. */
export default function WelcomeScreen({ navigation }: Props) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Welcome</Text>
      <Text style={styles.body}>
        This app is a lifestyle support tool — it helps you plan and track meals against your conditions and
        symptoms. It is not a diagnosis or treatment, and it doesn’t replace advice from a healthcare provider.
      </Text>
      <Pressable style={styles.button} onPress={() => navigation.navigate('Conditions')}>
        <Text style={styles.buttonText}>Get started</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  title: { fontSize: 24, fontWeight: '600' },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.8 },
  button: { paddingVertical: 14, paddingHorizontal: 24, borderRadius: 8, backgroundColor: '#111827' },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
