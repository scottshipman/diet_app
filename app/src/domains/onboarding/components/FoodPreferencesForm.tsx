import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { database } from '../../../data';
import { getFoodPreferences, saveFoodPreferences } from '../../../data/foodPreferences';
import type { FoodPreferencesData } from '../../../data/foodPreferences';
import {
  ALLERGY_OPTIONS,
  COOKING_TIME_OPTIONS,
  DIETARY_PATTERN_OPTIONS,
  EQUIPMENT_OPTIONS,
} from '../../../content';
import type { AllergenId, CookingTimePreference, DietaryPattern, EquipmentId } from '../../../content';

export interface FoodPreferencesFormProps {
  onComplete: () => void;
  submitLabel: string;
}

/**
 * Entirely optional — nothing here has the "no default" requirement the
 * weekly reminder has, so every field can be left blank and the whole
 * step skipped. See app/README.md "Food preferences notes" for where
 * these option lists came from (owner-confirmed, not the design guide's
 * unspecified "etc.").
 */
export default function FoodPreferencesForm({ onComplete, submitLabel }: FoodPreferencesFormProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dietaryPattern, setDietaryPattern] = useState<DietaryPattern | null>(null);
  const [allergies, setAllergies] = useState<AllergenId[]>([]);
  const [dislikedIngredients, setDislikedIngredients] = useState<string[]>([]);
  const [ingredientInput, setIngredientInput] = useState('');
  const [cookingTimePreference, setCookingTimePreference] = useState<CookingTimePreference | null>(null);
  const [equipment, setEquipment] = useState<EquipmentId[]>([]);

  useEffect(() => {
    let cancelled = false;
    getFoodPreferences(database).then((prefs) => {
      if (!cancelled) {
        if (prefs) {
          setDietaryPattern(prefs.dietaryPattern);
          setAllergies(prefs.allergies);
          setDislikedIngredients(prefs.dislikedIngredients);
          setCookingTimePreference(prefs.cookingTimePreference);
          setEquipment(prefs.equipment);
        }
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleAllergy(id: AllergenId) {
    setAllergies((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));
  }

  function toggleEquipment(id: EquipmentId) {
    setEquipment((prev) => (prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id]));
  }

  function addIngredient() {
    const trimmed = ingredientInput.trim();
    if (trimmed && !dislikedIngredients.includes(trimmed)) {
      setDislikedIngredients((prev) => [...prev, trimmed]);
    }
    setIngredientInput('');
  }

  function removeIngredient(ingredient: string) {
    setDislikedIngredients((prev) => prev.filter((i) => i !== ingredient));
  }

  async function handleSave() {
    setSaving(true);
    const prefs: FoodPreferencesData = {
      dietaryPattern,
      allergies,
      dislikedIngredients,
      cookingTimePreference,
      equipment,
    };
    await saveFoodPreferences(database, prefs);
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
      <Text style={styles.heading}>Food preferences</Text>
      <Text style={styles.sectionSubtext}>Entirely optional — skip anything you'd rather not answer.</Text>

      <Text style={styles.sectionHeading}>Dietary pattern</Text>
      <View style={styles.chipRow}>
        {DIETARY_PATTERN_OPTIONS.map((option) => {
          const selected = dietaryPattern === option.value;
          return (
            <Pressable
              key={option.value}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => setDietaryPattern(selected ? null : option.value)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionHeading}>Allergies / intolerances</Text>
      <View style={styles.chipRow}>
        {ALLERGY_OPTIONS.map((option) => {
          const selected = allergies.includes(option.value);
          return (
            <Pressable
              key={option.value}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => toggleAllergy(option.value)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionHeading}>Disliked ingredients</Text>
      <View style={styles.tagInputRow}>
        <TextInput
          style={styles.tagInput}
          placeholder="Type an ingredient"
          value={ingredientInput}
          onChangeText={setIngredientInput}
          onSubmitEditing={addIngredient}
          accessibilityLabel="Disliked ingredient"
        />
        <Pressable style={styles.addButton} onPress={addIngredient}>
          <Text style={styles.addButtonText}>Add</Text>
        </Pressable>
      </View>
      {dislikedIngredients.length > 0 && (
        <View style={styles.chipRow}>
          {dislikedIngredients.map((ingredient) => (
            <Pressable key={ingredient} style={styles.tagChip} onPress={() => removeIngredient(ingredient)}>
              <Text style={styles.tagChipText}>{ingredient} ✕</Text>
            </Pressable>
          ))}
        </View>
      )}

      <Text style={styles.sectionHeading}>Cooking time</Text>
      <View style={styles.chipRow}>
        {COOKING_TIME_OPTIONS.map((option) => {
          const selected = cookingTimePreference === option.value;
          return (
            <Pressable
              key={option.value}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => setCookingTimePreference(selected ? null : option.value)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.sectionHeading}>Equipment on hand</Text>
      <View style={styles.chipRow}>
        {EQUIPMENT_OPTIONS.map((option) => {
          const selected = equipment.includes(option.value);
          return (
            <Pressable
              key={option.value}
              style={[styles.chip, selected && styles.chipSelected]}
              onPress={() => toggleEquipment(option.value)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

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
  sectionHeading: { fontSize: 16, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  sectionSubtext: { fontSize: 13, opacity: 0.7, marginBottom: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  chipSelected: { backgroundColor: '#2FA84F', borderColor: '#2FA84F' },
  chipText: { fontSize: 14 },
  chipTextSelected: { color: '#FFFFFF', fontWeight: '600' },
  tagInputRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  tagInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
  },
  addButton: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8, backgroundColor: '#111827' },
  addButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  tagChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: '#F1F5F1',
  },
  tagChipText: { fontSize: 13 },
  submitButton: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 8,
    backgroundColor: '#111827',
    alignItems: 'center',
  },
  submitButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
