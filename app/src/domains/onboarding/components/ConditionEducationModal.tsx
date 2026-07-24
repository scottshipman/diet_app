import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getConditionEducationContent } from '../../../engine/conditionEducation';
import type { ConditionId } from '../../../engine/types';

export interface ConditionEducationModalProps {
  conditionId: ConditionId;
  onDismiss: () => void;
}

function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

/**
 * FDA SaMD educational-transparency: shown the moment a condition is
 * selected (never on deselection — see ConditionPicker.tsx's
 * handleChipPress/swapIn, the only two call sites that open this).
 * Content is entirely derived from engine/conditionEducation.ts, which
 * reads the same content/condition-rules.json data the evaluator actually
 * evaluates against — this modal can never disclose a number or source
 * that isn't the real one driving the app's real behavior.
 *
 * A plain conditionally-rendered overlay View, not React Native's `Modal`
 * component — matches this codebase's existing convention of no native
 * Modal usage anywhere, and keeps this trivially testable with ordinary
 * component queries. No tap-outside-to-dismiss and no auto-dismiss timer:
 * regulatory disclosure content should only go away on an explicit,
 * deliberate acknowledgement.
 */
export default function ConditionEducationModal({ conditionId, onDismiss }: ConditionEducationModalProps) {
  const content = getConditionEducationContent(conditionId);
  if (!content || content.thresholds.length === 0) {
    return null;
  }

  const isPlural = content.thresholds.length > 1;

  return (
    <View style={styles.overlay} testID="condition-education-modal">
      <View style={styles.card}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.heading}>{content.conditionName} Tracking Profile</Text>

          <Text style={styles.intro}>
            {isPlural
              ? 'Selecting this profile will adjust the following dashboard targets:'
              : 'Selecting this profile will adjust your dashboard target:'}
          </Text>

          {content.thresholds.map((threshold) => (
            <View key={threshold.ruleId} style={styles.thresholdBlock}>
              <Text style={styles.thresholdText}>
                Target Daily {threshold.label} {threshold.kind}: {formatNumber(threshold.value)}
                {threshold.unit ? ` ${threshold.unit}` : ''}
              </Text>
              <Text style={styles.sourceText}>Source: {threshold.source}</Text>
              {threshold.note && <Text style={styles.noteText}>{threshold.note}</Text>}
            </View>
          ))}

          <Text style={styles.disclaimer}>
            {isPlural
              ? 'These thresholds are an educational baseline. They do not replace a physician’s prescription.'
              : 'This threshold is an educational baseline. It does not replace a physician’s prescription.'}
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
  sourceText: { fontSize: 12, lineHeight: 17, color: '#1F2937', opacity: 0.85 },
  noteText: { fontSize: 12, lineHeight: 17, color: '#1F2937', opacity: 0.65, fontStyle: 'italic' },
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
