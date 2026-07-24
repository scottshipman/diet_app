import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import {
  getHealthDataConsentStatus,
  grantHealthDataConsent,
  revokeHealthDataConsent,
  type HealthDataConsentStatus,
} from '../../../data/healthDataConsent';
import HealthDataConsentForm from '../../onboarding/components/HealthDataConsentForm';

/**
 * Settings-side view of the same Health Data Collection Consent record
 * HealthDataConsentGate enforces on the Conditions/Symptoms screens.
 * Grant-only was the original scope; the owner then asked for a
 * revoke path too — per that decision, revoking flips `granted` to
 * false (re-locking Conditions/Symptoms behind the gate again) but does
 * NOT delete any already-collected user_conditions/user_symptoms rows,
 * and condition-aware features elsewhere keep working off that existing
 * data until the user re-consents. No confirmation dialog before
 * revoking — matches this codebase's existing convention of immediate,
 * un-confirmed destructive-ish actions (e.g. ShoppingListScreen's "Clear
 * checked items").
 */
export default function HealthDataConsentScreen() {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<HealthDataConsentStatus | null>(null);
  const [working, setWorking] = useState(false);

  const refresh = useCallback(async () => {
    const result = await getHealthDataConsentStatus(database);
    setStatus(result);
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleGrant() {
    await grantHealthDataConsent(database);
    await refresh();
  }

  async function handleRevoke() {
    setWorking(true);
    await revokeHealthDataConsent(database);
    await refresh();
    setWorking(false);
  }

  if (loading || !status) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!status.granted) {
    return <HealthDataConsentForm onGrant={handleGrant} />;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Health Information Privacy</Text>
      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>Status</Text>
        <Text style={styles.statusValue}>Granted</Text>
        {status.grantedAt && (
          <Text style={styles.statusMeta}>
            Granted on {status.grantedAt.toLocaleDateString()} at {status.grantedAt.toLocaleTimeString()}
          </Text>
        )}
      </View>
      <Text style={styles.body}>
        You've consented to this app collecting and storing your health condition and symptom data on this
        device. Revoking that consent immediately re-locks the Conditions and Symptoms screens — you'll need to
        consent again before you can view or edit either. Anything you've already entered stays on your device
        and isn't deleted by revoking.
      </Text>
      <Pressable style={styles.revokeButton} disabled={working} onPress={handleRevoke}>
        <Text style={styles.revokeButtonText}>{working ? 'Revoking…' : 'Revoke consent'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FEFBE8' },
  content: { padding: 20, gap: 16 },
  heading: { fontSize: 22, fontWeight: '700', color: '#1F2937' },
  statusCard: { backgroundColor: '#E6F7EF', borderRadius: 16, padding: 16, gap: 4 },
  statusLabel: { fontSize: 13, color: '#1F2937', opacity: 0.7 },
  statusValue: { fontSize: 18, fontWeight: '700', color: '#1B8A5A' },
  statusMeta: { fontSize: 12, color: '#1F2937', opacity: 0.6 },
  body: { fontSize: 14, lineHeight: 21, color: '#1F2937', opacity: 0.85 },
  revokeButton: {
    marginTop: 4,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DC2626',
    alignItems: 'center',
  },
  revokeButtonText: { color: '#DC2626', fontSize: 16, fontWeight: '700' },
});
