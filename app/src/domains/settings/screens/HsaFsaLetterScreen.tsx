import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { database } from '../../../data';
import { getActiveConditionIds } from '../../../data/activeConditions';
import { sweepStaleExportFiles } from '../../../data/exportFileCleanup';
import { conditions as conditionCatalog } from '../../../content';
import { buildHsaFsaLetterText } from '../../../content/hsaFsaLetterTemplate';
import type { ConditionId } from '../../../engine/types';
import type { SettingsStackScreenProps } from '../../../navigation/types';

type Props = SettingsStackScreenProps<'HsaFsaLetter'>;

const conditionNameById = new Map(conditionCatalog.map((c) => [c.id, c.name]));

/**
 * Phase 10 — renders the Letter of Medical Necessity template
 * (content/hsaFsaLetterTemplate.ts) so the user can read it before it
 * goes anywhere, then shares it as a plain-text file via the native share
 * sheet. Unlike the data export (which goes straight to the share sheet
 * with no preview — it's the user's own data going to their own storage),
 * this is a document meant for a third party (the user's doctor), so
 * showing the exact content first, with the disclaimer directly above it,
 * matters more here.
 */
export default function HsaFsaLetterScreen(_props: Props) {
  const [loading, setLoading] = useState(true);
  const [letterText, setLetterText] = useState('');

  useEffect(() => {
    let cancelled = false;
    getActiveConditionIds(database).then((ids: ConditionId[]) => {
      if (cancelled) {
        return;
      }
      const names = ids.map((id) => conditionNameById.get(id) ?? id);
      setLetterText(buildHsaFsaLetterText(names));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleShare() {
    sweepStaleExportFiles();
    const file = new File(Paths.cache, `hsa-fsa-letter-of-medical-necessity-${Date.now()}.txt`);
    file.write(letterText);

    const isAvailable = await Sharing.isAvailableAsync();
    if (!isAvailable) {
      return;
    }
    await Sharing.shareAsync(file.uri, { mimeType: 'text/plain', dialogTitle: 'Share Letter of Medical Necessity' });
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.disclaimerBox} accessibilityRole="alert">
        <Text style={styles.disclaimerText}>
          This is a draft template, not legal, tax, or medical advice. Have your healthcare provider review, complete,
          and sign it, and confirm eligibility with your HSA/FSA administrator or a tax professional before
          submitting it.
        </Text>
      </View>

      <Text style={styles.letterText}>{letterText}</Text>

      <Pressable style={styles.shareButton} onPress={handleShare}>
        <Text style={styles.shareButtonText}>Share</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 20, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEFBE8' },
  disclaimerBox: { backgroundColor: '#FDF6EC', borderRadius: 12, padding: 12, marginBottom: 16 },
  disclaimerText: { fontSize: 13, color: '#9A6B1E', lineHeight: 18 },
  letterText: { fontSize: 14, color: '#1F2937', lineHeight: 21, marginBottom: 20 },
  shareButton: { backgroundColor: '#1B8A5A', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  shareButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
