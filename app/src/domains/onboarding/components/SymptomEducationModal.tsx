import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getSymptomEducationContent } from '../../../engine/symptomEducation';

export interface SymptomEducationModalProps {
  symptomId: string;
  onDismiss: () => void;
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

function associationSentence(label: string, evidenceStrength: 'strong' | 'moderate' | 'weak'): string {
  if (evidenceStrength === 'weak') {
    return `Some evidence associates ${label} with this symptom.`;
  }
  if (evidenceStrength === 'moderate') {
    return `${label} has a moderate-evidence association with this symptom.`;
  }
  return `${label} is commonly associated with this symptom.`;
}

/**
 * FDA SaMD educational-transparency for Symptoms (PRD Story 6) — the
 * symptom counterpart to ConditionEducationModal, opened the moment a
 * symptom is newly logged (never on deselection; see
 * SymptomChecklist.tsx's toggleSymptom, the only call site that opens
 * this). Content is entirely derived from engine/symptomEducation.ts,
 * which reads the same general-population reference data
 * engine/symptomCorrelation.ts actually checks tracked intake against.
 *
 * Deliberately worded as a correlation the app will *watch for*, not a
 * target the app is *setting* — unlike selecting a condition, logging a
 * symptom never changes any dashboard number; it only changes whether a
 * nutrient gets highlighted in the Tracker if intake trends low. Per
 * Story 6, this must never assert the symptom is caused by or will be
 * resolved by diet — hence "associated with," never "caused by," and a
 * standing correlation-only + clinician-referral disclaimer, echoing
 * engine/symptomCorrelation.ts's own `buildSymptomCorrelationNote`
 * wording. Same non-native-Modal, explicit-dismiss-only pattern as
 * ConditionEducationModal — see that component's doc comment for why.
 *
 * Two citations per nutrient block, not one (2026-07-29 addition):
 * "Association source" backs the claim that this symptom is actually a
 * documented sign of low intake; "Target source" backs only the numeric
 * target shown above it. The owner caught these being conflated under a
 * single "Source:" line — the RDA citation said nothing about whether the
 * symptom itself was real, and for at least one pair (iron / brittle
 * nails) the association had no government backing at all despite a
 * legitimate-looking citation sitting right next to it. See
 * engine/symptomEducation.ts's own doc comment and app/README.md
 * "Symptom association sourcing notes."
 */
export default function SymptomEducationModal({ symptomId, onDismiss }: SymptomEducationModalProps) {
  const content = getSymptomEducationContent(symptomId);
  if (!content || content.thresholds.length === 0) {
    return null;
  }

  return (
    <View style={styles.overlay} testID="symptom-education-modal">
      <View style={styles.card}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.heading}>{content.symptomName} — Nutrient Watchlist</Text>

          <Text style={styles.intro}>
            Logging this symptom adds the nutrient(s) below to your Tracker's watchlist — if your tracked intake
            trends low against the general reference, we'll highlight it as a row worth noticing.
          </Text>

          {content.thresholds.map((threshold) => (
            <View key={threshold.nutrient} style={styles.thresholdBlock}>
              <Text style={styles.thresholdText}>
                General Daily {threshold.label} {threshold.kind}: {formatNumber(threshold.value)}
                {threshold.unit ? ` ${threshold.unit}` : ''}
              </Text>
              <Text style={styles.associationText}>
                {associationSentence(threshold.label, threshold.evidenceStrength)}
              </Text>
              <Text style={styles.sourceText}>Association source: {threshold.associationSource}</Text>
              <Text style={styles.sourceText}>Target source: {threshold.source}</Text>
            </View>
          ))}

          <Text style={styles.disclaimer}>
            This is an educational correlation, not a diagnosis. It doesn't confirm what's causing your symptom —
            persistent or severe symptoms are worth discussing with a healthcare provider.
          </Text>
        </ScrollView>

        <Pressable style={styles.dismissButton} onPress={onDismiss}>
          <Text style={styles.dismissButtonText}>Got it</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(31, 41, 55, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxHeight: '80%',
    backgroundColor: '#FEFBE8',
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  scrollContent: { gap: 12 },
  heading: { fontSize: 19, fontWeight: '700', color: '#1F2937' },
  intro: { fontSize: 14, lineHeight: 20, color: '#1F2937' },
  thresholdBlock: {
    backgroundColor: '#E6F7EF',
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  thresholdText: { fontSize: 14, fontWeight: '700', color: '#1B8A5A' },
  associationText: { fontSize: 12, lineHeight: 17, color: '#1F2937', opacity: 0.85 },
  sourceText: { fontSize: 12, lineHeight: 17, color: '#1F2937', opacity: 0.7 },
  disclaimer: { fontSize: 12, lineHeight: 17, color: '#1F2937', opacity: 0.7 },
  dismissButton: {
    marginTop: 4,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#1B8A5A',
    alignItems: 'center',
  },
  dismissButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
