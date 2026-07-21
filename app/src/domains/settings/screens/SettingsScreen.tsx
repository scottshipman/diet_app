import { ImageBackground, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import type { SettingsStackScreenProps } from '../../../navigation/types';

type Props = SettingsStackScreenProps<'SettingsHome'>;

const LINKS: { route: 'Conditions' | 'Symptoms' | 'FoodPreferences' | 'NotificationPreferences'; label: string }[] = [
  { route: 'Conditions', label: 'Conditions' },
  { route: 'Symptoms', label: 'Symptoms' },
  { route: 'FoodPreferences', label: 'Food preferences' },
  { route: 'NotificationPreferences', label: 'Notifications' },
];

export default function SettingsScreen({ navigation }: Props) {
  return (
    <ImageBackground
      source={require('../../../../assets/settings-main-background.png')}
      style={styles.background}
      resizeMode="cover"
    >
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.body}>Export and HSA/FSA doc land in Phase 10.</Text>

        {LINKS.map(({ route, label }) => (
          <Pressable key={route} style={styles.link} onPress={() => navigation.navigate(route)}>
            <Text style={styles.linkText}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  container: { flexGrow: 1, alignItems: 'stretch', justifyContent: 'flex-start', padding: 24, gap: 10 },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 4, textAlign: 'center', color: '#1F2937' },
  body: { fontSize: 15, textAlign: 'center', color: '#1F2937', opacity: 0.75, marginBottom: 16 },
  link: {
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
  },
  linkText: { fontSize: 16, fontWeight: '600', color: '#1B8A5A' },
});
