import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { database } from '../../../data';
import { getUserSymptomEntries, saveUserSymptomEntries } from '../../../data/userSymptoms';
import type { SymptomFrequency, UserSymptomEntry } from '../../../data/userSymptoms';
import { symptomLibrary } from '../../../content';
import type { SymptomBodySystem } from '../../../content';
import SymptomEducationModal from './SymptomEducationModal';

const BODY_SYSTEM_ORDER: { system: SymptomBodySystem; label: string }[] = [
  { system: 'hair_skin_nails', label: 'Hair, Skin & Nails' },
  { system: 'energy_muscle', label: 'Energy & Muscle' },
  { system: 'neurological', label: 'Neurological' },
  { system: 'bone_joint', label: 'Bone & Joint' },
  { system: 'vision', label: 'Vision' },
  { system: 'mouth_tongue', label: 'Mouth & Tongue' },
  { system: 'digestive', label: 'Digestive' },
  { system: 'cardiovascular', label: 'Cardiovascular' },
  { system: 'immune', label: 'Immune' },
  { system: 'metabolic', label: 'Metabolic' },
];

const FREQUENCY_OPTIONS: { value: SymptomFrequency; label: string }[] = [
  { value: 'occasional', label: 'Occasional' },
  { value: 'frequent', label: 'Frequent' },
  { value: 'persistent', label: 'Persistent' },
];

const symptomNameById = new Map(symptomLibrary.map((s) => [s.id, s.name]));

export interface SymptomChecklistProps {
  onComplete: () => void;
  submitLabel: string;
  helperText?: string;
}

export default function SymptomChecklist({ onComplete, submitLabel, helperText }: SymptomChecklistProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [entries, setEntries] = useState<UserSymptomEntry[]>([]);
  const [educatingSymptomId, setEducatingSymptomId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getUserSymptomEntries(database).then((result) => {
      if (!cancelled) {
        setEntries(result);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const entryFor = (symptomId: string) => entries.find((e) => e.symptomId === symptomId);

  /** FDA SaMD educational-transparency (PRD Story 6): logging a symptom —
   * never un-logging one — opens SymptomEducationModal for it, so
   * `alreadySelected` is checked before the state update, and the modal
   * trigger only fires down the "add" branch. Mirrors ConditionPicker's
   * addCondition/removeCondition split, just within one toggle function
   * since symptoms (unlike conditions) have no selection cap. */
  function toggleSymptom(symptomId: string) {
    const alreadySelected = entries.some((e) => e.symptomId === symptomId);
    setEntries((prev) => {
      if (alreadySelected) {
        return prev.filter((e) => e.symptomId !== symptomId);
      }
      return [...prev, { symptomId, frequency: 'occasional' }];
    });
    if (!alreadySelected) {
      setEducatingSymptomId(symptomId);
    }
  }

  function setFrequency(symptomId: string, frequency: SymptomFrequency) {
    setEntries((prev) => prev.map((e) => (e.symptomId === symptomId ? { ...e, frequency } : e)));
  }

  function setNotes(symptomId: string, notes: string) {
    setEntries((prev) => prev.map((e) => (e.symptomId === symptomId ? { ...e, notes } : e)));
  }

  async function handleSave() {
    setSaving(true);
    await saveUserSymptomEntries(database, entries);
    setSaving(false);
    onComplete();
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.heading}>Symptoms</Text>
        <Text style={styles.subheading}>{helperText ?? 'Log any symptoms you’re currently experiencing.'}</Text>

        {entries.length > 0 && (
          <View style={styles.selectedSection}>
            <Text style={styles.selectedHeading}>Selected ({entries.length})</Text>
            {entries.map((entry) => (
              <View key={entry.symptomId} style={styles.selectedCard}>
                <View style={styles.selectedRowHeader}>
                  <Text style={styles.selectedName}>{symptomNameById.get(entry.symptomId)}</Text>
                  <Pressable onPress={() => toggleSymptom(entry.symptomId)}>
                    <Text style={styles.removeLink}>Remove</Text>
                  </Pressable>
                </View>
                <View style={styles.segmentedControl}>
                  {FREQUENCY_OPTIONS.map((option) => {
                    const active = entry.frequency === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        style={[styles.segmentButton, active && styles.segmentButtonActive]}
                        onPress={() => setFrequency(entry.symptomId, option.value)}
                      >
                        <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{option.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <TextInput
                  style={styles.notesInput}
                  placeholder="Add a note (optional)"
                  value={entry.notes ?? ''}
                  onChangeText={(text) => setNotes(entry.symptomId, text)}
                />
              </View>
            ))}
          </View>
        )}

        {BODY_SYSTEM_ORDER.map(({ system, label }) => {
          const symptoms = symptomLibrary.filter((s) => s.bodySystem === system);
          if (symptoms.length === 0) {
            return null;
          }
          return (
            <View key={system} style={styles.group}>
              <Text style={styles.groupHeading}>{label}</Text>
              <View style={styles.chipRow}>
                {symptoms.map((symptom) => {
                  const selected = !!entryFor(symptom.id);
                  return (
                    <Pressable
                      key={symptom.id}
                      testID={`symptom-chip-${symptom.id}`}
                      style={[styles.chip, selected && styles.chipSelected]}
                      onPress={() => toggleSymptom(symptom.id)}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{symptom.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}

        <Pressable style={styles.submitButton} onPress={handleSave} disabled={saving}>
          <Text style={styles.submitButtonText}>{saving ? 'Saving…' : submitLabel}</Text>
        </Pressable>
      </ScrollView>

      {educatingSymptomId && (
        <SymptomEducationModal symptomId={educatingSymptomId} onDismiss={() => setEducatingSymptomId(null)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FEFBE8' },
  heading: { fontSize: 22, fontWeight: '700', marginBottom: 4, color: '#1F2937' },
  subheading: { fontSize: 14, opacity: 0.7, marginBottom: 16, color: '#1F2937' },
  selectedSection: { marginBottom: 20 },
  selectedHeading: { fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#1F2937' },
  selectedCard: {
    backgroundColor: '#E6F7EF',
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    gap: 8,
  },
  selectedRowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectedName: { fontSize: 15, fontWeight: '600', color: '#1B8A5A' },
  removeLink: { fontSize: 13, color: '#DC2626' },
  group: { marginBottom: 18 },
  groupHeading: { fontSize: 15, fontWeight: '600', marginBottom: 8, color: '#1B8A5A' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  chipSelected: { backgroundColor: '#1B8A5A', borderColor: '#1B8A5A' },
  chipText: { fontSize: 14, color: '#1F2937' },
  chipTextSelected: { color: '#FFFFFF', fontWeight: '600' },
  segmentedControl: { flexDirection: 'row', gap: 6 },
  segmentButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1B8A5A',
    backgroundColor: '#FFFFFF',
  },
  segmentButtonActive: { backgroundColor: '#1B8A5A' },
  segmentText: { fontSize: 12, color: '#1B8A5A', fontWeight: '600' },
  segmentTextActive: { color: '#FFFFFF' },
  notesInput: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    color: '#1F2937',
  },
  submitButton: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#1B8A5A',
    alignItems: 'center',
  },
  submitButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
