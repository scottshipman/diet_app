import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export interface HealthDataConsentFormProps {
  onGrant: () => void | Promise<void>;
}

/**
 * The explicit, separate consent Washington's My Health My Data Act and
 * Nevada SB 370 require before collecting consumer health data — a
 * bundled Terms of Service / Privacy Policy checkbox doesn't satisfy
 * either statute, regardless of what the surrounding screen discloses.
 * Two equally-weighted buttons (owner-specified copy/layout, 2026-07-24),
 * not a checkbox-then-submit pattern — neither option is pre-selected or
 * visually favored, so choosing is always a deliberate tap, never a
 * pre-checked default. "I Do Not Consent" is a local, non-persisted
 * acknowledgement only (there's no "declined" state in the schema — MHMDA
 * requires not collecting data without consent, not logging refusals);
 * the user can still tap "I Consent" afterward if they change their mind.
 * Purely presentational — HealthDataConsentGate owns persisting the grant
 * and re-checking status, and the Settings consent screen reuses this
 * same form when re-granting after a revoke, so the copy and the
 * affirmative-action requirement stay identical everywhere consent is
 * collected.
 */
export default function HealthDataConsentForm({ onGrant }: HealthDataConsentFormProps) {
  const [declined, setDeclined] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleConsent() {
    setDeclined(false);
    setSaving(true);
    await onGrant();
    setSaving(false);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Health Information Privacy</Text>

      <Text style={styles.body}>
        To customize your nutrient tracking tables, you may select specific health profiles on the next screen.
      </Text>

      <View style={styles.bulletList}>
        <Text style={styles.bullet}>
          <Text style={styles.bulletLabel}>What we collect: </Text>
          Your selected profile names.
        </Text>
        <Text style={styles.bullet}>
          <Text style={styles.bulletLabel}>Where it stays: </Text>
          Locked strictly on this device.
        </Text>
        <Text style={styles.bullet}>
          <Text style={styles.bulletLabel}>Who sees it: </Text>
          No one. We never transmit or sell it.
        </Text>
      </View>

      <Text style={styles.body}>
        By tapping "I Consent," you authorize Convita to locally process this health data to adjust your
        nutrition goals.
      </Text>

      {declined && (
        <Text style={styles.declinedNotice}>
          Health data collection is required to select conditions or log symptoms. You can tap "I Consent" above
          any time you change your mind.
        </Text>
      )}

      <View style={styles.buttonRow}>
        <Pressable style={styles.declineButton} disabled={saving} onPress={() => setDeclined(true)}>
          <Text style={styles.declineButtonText}>I Do Not Consent</Text>
        </Pressable>
        <Pressable style={styles.consentButton} disabled={saving} onPress={handleConsent}>
          <Text style={styles.consentButtonText}>{saving ? 'Saving…' : 'I Consent'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 20, gap: 16 },
  heading: { fontSize: 22, fontWeight: '700', color: '#1F2937' },
  body: { fontSize: 14, lineHeight: 21, color: '#1F2937', opacity: 0.85 },
  bulletList: { gap: 8 },
  bullet: { fontSize: 14, lineHeight: 20, color: '#1F2937' },
  bulletLabel: { fontWeight: '700', color: '#1B8A5A' },
  declinedNotice: {
    fontSize: 13,
    lineHeight: 19,
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 12,
  },
  buttonRow: { flexDirection: 'row', gap: 12, marginTop: 4 },
  declineButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#9CA3AF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  declineButtonText: { color: '#4B5563', fontSize: 15, fontWeight: '700' },
  consentButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#1B8A5A',
    alignItems: 'center',
  },
  consentButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
