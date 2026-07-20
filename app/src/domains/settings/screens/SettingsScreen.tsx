import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import type { SettingsStackScreenProps } from '../../../navigation/types';

type Props = SettingsStackScreenProps<'SettingsHome'>;

export default function SettingsScreen({ navigation }: Props) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Settings</Text>
      <Text style={styles.body}>Export and HSA/FSA doc land in Phase 10.</Text>

      <Pressable style={styles.link} onPress={() => navigation.navigate('Conditions')}>
        <Text style={styles.linkText}>Conditions</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => navigation.navigate('Symptoms')}>
        <Text style={styles.linkText}>Symptoms</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => navigation.navigate('FoodPreferences')}>
        <Text style={styles.linkText}>Food preferences</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => navigation.navigate('NotificationPreferences')}>
        <Text style={styles.linkText}>Notifications</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'stretch', justifyContent: 'flex-start', padding: 24, gap: 8 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8, textAlign: 'center' },
  body: { fontSize: 15, textAlign: 'center', opacity: 0.7, marginBottom: 16 },
  link: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#F1F5F1' },
  linkText: { fontSize: 16 },
});
