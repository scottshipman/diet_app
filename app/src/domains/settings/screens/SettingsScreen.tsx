import { useState } from 'react';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { database } from '../../../data';
import { exportLocalDataToFile } from '../../../data/exportToFile';
import type { SettingsStackScreenProps } from '../../../navigation/types';

type Props = SettingsStackScreenProps<'SettingsHome'>;

const LINKS: { route: 'Conditions' | 'Symptoms' | 'FoodPreferences' | 'NotificationPreferences'; label: string }[] = [
  { route: 'Conditions', label: 'Conditions' },
  { route: 'Symptoms', label: 'Symptoms' },
  { route: 'FoodPreferences', label: 'Food preferences' },
  { route: 'NotificationPreferences', label: 'Notifications' },
];

type ExportState = 'idle' | 'exporting' | 'failed';

export default function SettingsScreen({ navigation }: Props) {
  const [exportState, setExportState] = useState<ExportState>('idle');

  async function handleExport() {
    setExportState('exporting');
    try {
      await exportLocalDataToFile(database);
      setExportState('idle');
    } catch {
      setExportState('failed');
    }
  }

  return (
    <ImageBackground
      source={require('../../../../assets/settings-main-background.png')}
      style={styles.background}
      resizeMode="cover"
    >
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Customize Your Experience</Text>

        {LINKS.map(({ route, label }) => (
          <Pressable key={route} style={styles.link} onPress={() => navigation.navigate(route)}>
            <Text style={styles.linkText}>{label}</Text>
          </Pressable>
        ))}

        <Pressable style={styles.link} onPress={() => navigation.navigate('HsaFsaLetter')}>
          <Text style={styles.linkText}>HSA/FSA letter</Text>
        </Pressable>

        <Pressable style={styles.link} onPress={handleExport} disabled={exportState === 'exporting'}>
          <Text style={styles.linkText}>
            {exportState === 'exporting' ? 'Exporting…' : 'Export my data'}
          </Text>
        </Pressable>
        {exportState === 'failed' && (
          <Text style={styles.errorText}>Export failed — please try again.</Text>
        )}
      </ScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  container: { flexGrow: 1, alignItems: 'stretch', justifyContent: 'flex-start', padding: 24, gap: 10 },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 4, textAlign: 'center', color: '#1F2937' },
  link: {
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
  },
  linkText: { fontSize: 16, fontWeight: '600', color: '#1B8A5A' },
  errorText: { fontSize: 13, color: '#DC2626', textAlign: 'center' },
});
