import { StyleSheet, Text, View } from 'react-native';

interface Props {
  symptomNames: string[];
}

/**
 * PRD Story 6's hard-coded red-flag path, rendered — per the owner's
 * decision (Phase 9), a persistent banner on the Tracker, using the
 * design guide's "Alert/caution banner" component (§2.5: Alert Red,
 * "reserved exclusively for medical caution and red-flag symptom
 * routing... no celebratory motion, appear with a simple, immediate
 * fade-in"). Renders nothing when no red-flag symptom is currently
 * logged. Always the primary response for a red-flag symptom — it is
 * never paired with a nutrient-correlation note for that same symptom
 * (see engine/symptomCorrelation.ts, which never evaluates nutrient rules
 * for a red-flag symptom in the first place).
 */
export default function RedFlagBanner({ symptomNames }: Props) {
  if (symptomNames.length === 0) {
    return null;
  }

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Text style={styles.title}>Please see a healthcare provider</Text>
      <Text style={styles.body}>
        You've logged {symptomNames.join(', ')} — this can indicate something more urgent or unrelated to diet, so it's
        worth discussing directly with a healthcare provider rather than a nutrient note here.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: '#FDECEC', borderRadius: 12, borderWidth: 1, borderColor: '#DC2626', padding: 12, marginBottom: 12 },
  title: { fontSize: 14, fontWeight: '700', color: '#DC2626', marginBottom: 4 },
  body: { fontSize: 13, color: '#7A1F1F', lineHeight: 18 },
});
