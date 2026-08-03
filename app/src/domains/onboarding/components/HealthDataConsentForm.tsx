import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export interface HealthDataConsentFormProps {
  onGrant: () => void | Promise<void>;
  /** Called after "I Do Not Consent" is tapped, in addition to (not
   * instead of) the local declined-notice feedback below — e.g.
   * OnboardingStack uses this to skip past the Conditions/Symptoms steps
   * straight to Food Preferences, since there's nothing left this screen
   * can collect once consent is declined. Omitted in contexts with no
   * "next step" to skip to (Settings) — declining there just shows the
   * notice and leaves the user on the gate. */
  onDecline?: () => void;
}

type Choice = 'consent' | 'decline' | null;

/**
 * The explicit, separate consent Washington's My Health My Data Act and
 * Nevada SB 370 require before collecting consumer health data — a
 * bundled Terms of Service / Privacy Policy checkbox doesn't satisfy
 * either statute, regardless of what the surrounding screen discloses.
 * Two equally-weighted buttons (owner-specified copy/layout, 2026-07-24),
 * not a checkbox-then-submit pattern. Both buttons render **identically**
 * until tapped (owner correction, 2026-07-24 — the initial build had "I
 * Consent" pre-styled green/filled while "I Do Not Consent" stayed a
 * neutral outline, which itself visually favored one choice, defeating
 * the "neither option is pre-selected or visually favored" requirement).
 * Only the tapped button — whichever one it is — switches to the green
 * "chosen" style, as feedback that a deliberate action was taken; it is
 * never a signal that green specifically means "yes."
 *
 * "I Do Not Consent" is a local, non-persisted acknowledgement only
 * (there's no "declined" state in the schema — MHMDA requires not
 * collecting data without consent, not logging refusals); the user can
 * still tap "I Consent" afterward if they change their mind, which
 * re-styles that button instead. `onDecline` (2026-07-24, owner request)
 * lets a caller react to that tap — e.g. skip forward past screens that
 * can no longer collect anything — without this component knowing
 * anything about navigation itself. Purely presentational —
 * HealthDataConsentGate owns persisting the grant and re-checking
 * status, and the Settings consent screen reuses this same form when
 * re-granting after a revoke, so the copy and the affirmative-action
 * requirement stay identical everywhere consent is collected.
 *
 * "Who sees it" bullet corrected 2026-07-29 (owner-caught inaccuracy,
 * found while fixing the same claim on WelcomeScreen.tsx): it used to say
 * "No one. We never transmit or sell it," which was wrong the moment
 * Phase 7 shipped — TrackerScreen.tsx sends each active condition's real
 * name plus a derived nutrient fact to the real backend
 * (RealExplanationProvider) any time a user with that condition views the
 * Tracker, to generate the plain-language recap. "Where it stays: Locked
 * strictly on this device" is untouched and still true — the *persisted*
 * `user_conditions`/`user_symptoms` record genuinely never leaves the
 * device; only a per-request derived fact does, for that one feature,
 * which the corrected "Who sees it" bullet now discloses. Matches the
 * already-accurate framing on the public website (website/index.html).
 *
 * "Who sees it" bullet corrected again 2026-08-03 (security review finding):
 * the word "de-identified" was itself misleading — `buildConditionFacts()`
 * (explanationFacts.ts) sends the real condition name verbatim (e.g.
 * "Chronic Kidney Disease — sodium limit"), not a stripped/generic label.
 * There's no way to keep that string useful to the LLM's narration while
 * also omitting the condition name, so the bullet now discloses what's
 * actually true — no name/account ID is ever sent (Convita collects
 * neither) — rather than claiming the health-condition content itself is
 * anonymized.
 */
export default function HealthDataConsentForm({ onGrant, onDecline }: HealthDataConsentFormProps) {
  const [choice, setChoice] = useState<Choice>(null);
  const [saving, setSaving] = useState(false);

  async function handleConsent() {
    setChoice('consent');
    setSaving(true);
    await onGrant();
    setSaving(false);
  }

  function handleDecline() {
    setChoice('decline');
    onDecline?.();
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
          Never sold. Never your name or an account ID—Convita doesn't collect either. For AI-generated
          explanations, the specific condition and nutrient detail involved (e.g., "Chronic Kidney Disease —
          sodium limit") is sent for that one request only.
        </Text>
      </View>

      <Text style={styles.body}>
        By tapping "I Consent," you authorize Convita to locally process this health data to adjust your
        nutrition goals.
      </Text>

      {choice === 'decline' && (
        <Text style={styles.declinedNotice}>
          Health data collection is required to select conditions or log symptoms. You can tap "I Consent" above
          any time you change your mind.
        </Text>
      )}

      <View style={styles.buttonRow}>
        <Pressable
          style={[styles.button, choice === 'decline' && styles.buttonChosen]}
          disabled={saving}
          onPress={handleDecline}
        >
          <Text style={[styles.buttonText, choice === 'decline' && styles.buttonTextChosen]}>
            I Do Not Consent
          </Text>
        </Pressable>
        <Pressable
          style={[styles.button, choice === 'consent' && styles.buttonChosen]}
          disabled={saving}
          onPress={handleConsent}
        >
          <Text style={[styles.buttonText, choice === 'consent' && styles.buttonTextChosen]}>
            {saving ? 'Saving…' : 'I Consent'}
          </Text>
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
  // Both buttons share this exact base style — neither is visually
  // favored until the user actually taps one (see doc comment above).
  button: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#9CA3AF',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
  },
  buttonText: { color: '#4B5563', fontSize: 15, fontWeight: '700' },
  // Applied to whichever button was actually tapped, regardless of which
  // one that is — a feedback state, not a "green = yes" affordance.
  buttonChosen: { backgroundColor: '#1B8A5A', borderColor: '#1B8A5A' },
  buttonTextChosen: { color: '#FFFFFF' },
});
