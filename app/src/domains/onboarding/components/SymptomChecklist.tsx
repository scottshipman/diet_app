import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { database } from '../../../data';
import { getUserSymptomEntries, saveUserSymptomEntries } from '../../../data/userSymptoms';
import type { SymptomFrequency, UserSymptomEntry } from '../../../data/userSymptoms';
import { symptomLibrary } from '../../../content';
import type { SymptomBodySystem } from '../../../content';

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

export interface SymptomChecklistProps {
  onComplete: () => void;
  submitLabel: string;
  helperText?: string;
}

export default function SymptomChecklist({ onComplete, submitLabel, helperText }: SymptomChecklistProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [entries, setEntries] = useState<UserSymptomEntry[]>([]);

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

  function toggleSymptom(symptomId: string) {
    setEntries((prev) => {
      if (prev.some((e) => e.symptomId === symptomId)) {
        return prev.filter((e) => e.symptomId !== symptomId);
      }
      return [...prev, { symptomId, frequency: 'occasional' }];
    });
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
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Symptoms</Text>
      <Text style={styles.subheading}>{helperText ?? 'Log any symptoms you’re currently experiencing.'}</Text>

      {BODY_SYSTEM_ORDER.map(({ system, label }) => {
        const symptoms = symptomLibrary.filter((s) => s.bodySystem === system);
        if (symptoms.length === 0) {
          return null;
        }
        return (
          <View key={system} style={styles.group}>
            <Text style={styles.groupHeading}>{label}</Text>
            {symptoms.map((symptom) => {
              const entry = entryFor(symptom.id);
              const selected = !!entry;
              return (
                <View key={symptom.id} style={styles.symptomBlock}>
                  <Pressable style={styles.symptomRow} onPress={() => toggleSymptom(symptom.id)}>
                    <Text style={[styles.symptomName, selected && styles.symptomNameSelected]}>{symptom.name}</Text>
                  </Pressable>
                  {entry && (
                    <View style={styles.symptomDetail}>
                      <View style={styles.segmentedControl}>
                        {FREQUENCY_OPTIONS.map((option) => {
                          const active = entry.frequency === option.value;
                          return (
                            <Pressable
                              key={option.value}
                              style={[styles.segmentButton, active && styles.segmentButtonActive]}
                              onPress={() => setFrequency(symptom.id, option.value)}
                            >
                              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                                {option.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      <TextInput
                        style={styles.notesInput}
                        placeholder="Add a note (optional)"
                        value={entry.notes ?? ''}
                        onChangeText={(text) => setNotes(symptom.id, text)}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        );
      })}

      <Pressable style={styles.submitButton} onPress={handleSave} disabled={saving}>
        <Text style={styles.submitButtonText}>{saving ? 'Saving…' : submitLabel}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  heading: { fontSize: 22, fontWeight: '600', marginBottom: 4 },
  subheading: { fontSize: 14, opacity: 0.7, marginBottom: 16 },
  group: { marginBottom: 18 },
  groupHeading: { fontSize: 15, fontWeight: '600', marginBottom: 8, opacity: 0.8 },
  symptomBlock: { marginBottom: 6 },
  symptomRow: { paddingVertical: 8 },
  symptomName: { fontSize: 15 },
  symptomNameSelected: { fontWeight: '600', color: '#2FA84F' },
  symptomDetail: { paddingBottom: 10, paddingLeft: 4, gap: 8 },
  segmentedControl: { flexDirection: 'row', gap: 6 },
  segmentButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  segmentButtonActive: { backgroundColor: '#111827', borderColor: '#111827' },
  segmentText: { fontSize: 12 },
  segmentTextActive: { color: '#FFFFFF', fontWeight: '600' },
  notesInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
  },
  submitButton: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 8,
    backgroundColor: '#111827',
    alignItems: 'center',
  },
  submitButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
