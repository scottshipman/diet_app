import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { database } from '../../../data';
import { getUserConditionSelections, saveUserConditionSelections } from '../../../data/userConditions';
import type { UserConditionSelection } from '../../../data/userConditions';
import { conditions as conditionCatalog } from '../../../content';
import type { ConditionCategory, ConditionId } from '../../../engine/types';
import ConditionEducationModal from './ConditionEducationModal';

const MAX_CONDITIONS = 5;

/** Display grouping per the design guide §1.1 — "Renal/Hepatic" is shown
 * as one group even though the catalog stores renal/hepatic separately. */
const DISPLAY_GROUPS: { label: string; categories: ConditionCategory[] }[] = [
  { label: 'Cardiometabolic', categories: ['cardiometabolic'] },
  { label: 'Weight', categories: ['weight'] },
  { label: 'Renal/Hepatic', categories: ['renal', 'hepatic'] },
  { label: 'Mental Health', categories: ['mental_health'] },
];

const conditionNameById = new Map(conditionCatalog.map((c) => [c.id, c.name]));

export interface ConditionPickerProps {
  onComplete: () => void;
  submitLabel: string;
}

export default function ConditionPicker({ onComplete, submitLabel }: ConditionPickerProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selections, setSelections] = useState<UserConditionSelection[]>([]);
  const [pendingConditionId, setPendingConditionId] = useState<ConditionId | null>(null);
  const [educatingConditionId, setEducatingConditionId] = useState<ConditionId | null>(null);

  useEffect(() => {
    let cancelled = false;
    getUserConditionSelections(database).then((result) => {
      if (!cancelled) {
        setSelections(result);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const isSelected = (id: ConditionId) => selections.some((s) => s.conditionId === id);

  function removeCondition(id: ConditionId) {
    setSelections((prev) => prev.filter((s) => s.conditionId !== id));
    if (pendingConditionId) {
      setPendingConditionId(null);
    }
  }

  /** Both call sites below (a direct under-cap select, and a cap-of-5
   * swap-in) are the only two places a condition actually becomes newly
   * selected — `setEducatingConditionId` here, and nowhere on the
   * deselect/remove path, is what makes the FDA SaMD educational-
   * transparency modal fire only on selection, never on deselection. */
  function addCondition(id: ConditionId) {
    setSelections((prev) => [...prev, { conditionId: id }]);
    setEducatingConditionId(id);
  }

  function swapIn(targetId: ConditionId, incomingId: ConditionId) {
    setSelections((prev) => [...prev.filter((s) => s.conditionId !== targetId), { conditionId: incomingId }]);
    setPendingConditionId(null);
    setEducatingConditionId(incomingId);
  }

  function updateNotes(id: ConditionId, notes: string) {
    setSelections((prev) => prev.map((s) => (s.conditionId === id ? { ...s, notes } : s)));
  }

  function handleChipPress(id: ConditionId) {
    if (isSelected(id)) {
      if (pendingConditionId) {
        swapIn(id, pendingConditionId);
      } else {
        removeCondition(id);
      }
      return;
    }

    // Unselected chip pressed.
    if (selections.length < MAX_CONDITIONS) {
      addCondition(id);
      return;
    }

    // Already at the cap of 5 — enter (or switch) the deprioritize prompt
    // rather than silently dropping an existing selection, per PRD Story 1.
    setPendingConditionId(id);
  }

  async function handleSave() {
    setSaving(true);
    await saveUserConditionSelections(database, selections);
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

  const pendingConditionName = pendingConditionId ? conditionNameById.get(pendingConditionId) : null;

  return (
    <View style={styles.root}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.heading}>Conditions</Text>
        <Text style={styles.subheading}>Select up to {MAX_CONDITIONS} conditions.</Text>

        {pendingConditionId && (
          <View style={styles.promptBanner}>
            <Text style={styles.promptText}>
              You have {MAX_CONDITIONS} conditions selected. Tap one below to replace it with {pendingConditionName}.
            </Text>
            <Pressable onPress={() => setPendingConditionId(null)}>
              <Text style={styles.promptCancel}>Cancel</Text>
            </Pressable>
          </View>
        )}

        {selections.length > 0 && (
          <View style={styles.selectedSection}>
            <Text style={styles.selectedHeading}>
              Selected ({selections.length}/{MAX_CONDITIONS})
            </Text>
            {selections.map((selection) => (
              <View key={selection.conditionId} style={styles.selectedRow}>
                <View style={styles.selectedRowHeader}>
                  <Text style={styles.selectedName}>{conditionNameById.get(selection.conditionId)}</Text>
                  <Pressable onPress={() => removeCondition(selection.conditionId)}>
                    <Text style={styles.removeLink}>Remove</Text>
                  </Pressable>
                </View>
                <TextInput
                  style={styles.notesInput}
                  placeholder="Add a note (optional)"
                  value={selection.notes ?? ''}
                  onChangeText={(text) => updateNotes(selection.conditionId, text)}
                />
              </View>
            ))}
          </View>
        )}

        {DISPLAY_GROUPS.map((group) => {
          const groupConditions = conditionCatalog.filter((c) => group.categories.includes(c.category));
          if (groupConditions.length === 0) {
            return null;
          }
          return (
            <View key={group.label} style={styles.group}>
              <Text style={styles.groupHeading}>{group.label}</Text>
              <View style={styles.chipRow}>
                {groupConditions.map((condition) => {
                  const selected = isSelected(condition.id as ConditionId);
                  return (
                    <Pressable
                      key={condition.id}
                      style={[styles.chip, selected && styles.chipSelected]}
                      onPress={() => handleChipPress(condition.id as ConditionId)}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{condition.name}</Text>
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

      {educatingConditionId && (
        <ConditionEducationModal
          conditionId={educatingConditionId}
          onDismiss={() => setEducatingConditionId(null)}
        />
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
  promptBanner: { backgroundColor: '#FEF3C7', borderRadius: 16, padding: 12, marginBottom: 16, gap: 8 },
  promptText: { fontSize: 14, color: '#92400E' },
  promptCancel: { fontSize: 14, fontWeight: '600', color: '#92400E' },
  selectedSection: { marginBottom: 20 },
  selectedHeading: { fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#1F2937' },
  selectedRow: { backgroundColor: '#E6F7EF', borderRadius: 16, padding: 12, marginBottom: 10 },
  selectedRowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectedName: { fontSize: 15, fontWeight: '600', color: '#1B8A5A' },
  removeLink: { fontSize: 13, color: '#DC2626' },
  notesInput: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    color: '#1F2937',
  },
  group: { marginBottom: 16 },
  groupHeading: { fontSize: 15, fontWeight: '600', marginBottom: 8, color: '#1B8A5A' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  chipSelected: { backgroundColor: '#1B8A5A', borderColor: '#1B8A5A' },
  chipText: { fontSize: 14, color: '#1F2937' },
  chipTextSelected: { color: '#FFFFFF', fontWeight: '600' },
  submitButton: {
    marginTop: 12,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#1B8A5A',
    alignItems: 'center',
  },
  submitButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
