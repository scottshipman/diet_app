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

/**
 * No in-body "Customize Your Experience" title (owner-requested
 * 2026-07-22, applied to all 5 tab screens) — `SettingsStack`'s native
 * header already shows it (see that file's `options.title`), so a second
 * one here was pure redundancy costing vertical space.
 */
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
        {LINKS.map(({ route, label }) => (
          <Pressable key={route} style={styles.link} onPress={() => navigation.navigate(route)}>
            <Text style={styles.linkText}>{label}</Text>
          </Pressable>
        ))}

        <Pressable style={styles.link} onPress={() => navigation.navigate('HsaFsaLetter')}>
          <Text style={styles.linkText}>HSA/FSA letter</Text>
        </Pressable>

        <Pressable style={styles.link} onPress={() => navigation.navigate('Faq')}>
          <Text style={styles.linkText}>Help & FAQ</Text>
        </Pressable>

        <Pressable style={styles.link} onPress={() => navigation.navigate('HealthDataConsent')}>
          <Text style={styles.linkText}>Health data consent</Text>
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
  link: {
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
  },
  linkText: { fontSize: 16, fontWeight: '600', color: '#1B8A5A' },
  errorText: { fontSize: 13, color: '#DC2626', textAlign: 'center' },
});
