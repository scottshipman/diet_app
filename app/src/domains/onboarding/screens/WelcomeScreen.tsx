import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';
import type { OnboardingStackScreenProps } from '../../../navigation/types';

type Props = OnboardingStackScreenProps<'Welcome'>;

/**
 * Value framing per the design guide §1.1, step 1 — no data entry here.
 * Background photo with the copy in a translucent dark card (rather than
 * bare white text on the scrim) — a uniform scrim alone isn't reliably AA
 * against a food photo's bright regions (e.g. a white plate), while the
 * card's fixed tone guarantees contrast regardless of what's behind it.
 */
export default function WelcomeScreen({ navigation }: Props) {
  return (
    <ImageBackground
      source={require('../../../../assets/welcome-background.jpeg')}
      style={styles.background}
      resizeMode="cover"
    >
      <View style={styles.scrim} />
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>Welcome</Text>
          <Text style={styles.body}>
            This app is a lifestyle support tool — it helps you plan and track meals against your conditions and
            symptoms. It is not a diagnosis or treatment, and it doesn’t replace advice from a healthcare provider.
          </Text>
          <Pressable style={styles.button} onPress={() => navigation.navigate('Conditions')}>
            <Text style={styles.buttonText}>Get started</Text>
          </Pressable>
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(31, 41, 55, 0.25)' },
  container: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', padding: 24 },
  card: {
    width: '100%',
    backgroundColor: 'rgba(31, 41, 55, 0.78)',
    borderRadius: 24,
    padding: 24,
    gap: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 32, fontWeight: '700', color: '#FFFFFF' },
  body: { fontSize: 16, textAlign: 'center', color: '#FFFFFF', opacity: 0.95, lineHeight: 24 },
  button: { paddingVertical: 14, paddingHorizontal: 28, borderRadius: 12, backgroundColor: '#1B8A5A', width: '100%' },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', textAlign: 'center' },
});
