import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { database } from '../../../data';
import { logManualFoodEntry, logRecipeEntry, resolveLoggedAt } from '../../../data/foodLog';
import { RealNutrientDataProvider } from '../../../providers/real/RealNutrientDataProvider';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { FoodSummary, FoodWithNutrients } from '../../../providers/NutrientDataProvider';
import type { MealType, Recipe, RecipeSummary } from '../../../providers/RecipeProvider';
import type { RootStackScreenProps } from '../../../navigation/types';
import { fullDayLabel } from '../dateLabels';

type Props = RootStackScreenProps<'AddLogEntry'>;

const nutrientProvider = new RealNutrientDataProvider();
const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);

const MEAL_SLOTS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
type Source = 'food' | 'recipe';

/**
 * Manual entry + recipe-based (portion-scaled) logging (Phase 5's AC).
 * Root-level screen, same navigation pattern as RecipeDetail — see
 * navigation/types.ts. Manual entry now searches real USDA FoodData
 * Central Branded Foods via `RealNutrientDataProvider` (swapped in
 * 2026-07-22, once the backend's live USDA routes/Cognito/secret were
 * confirmed actually deployed — see app/README.md "Tracker notes"),
 * replacing the mock's fixed 12-food catalog. Every logged entry still
 * gets a real, evaluable nutrient profile rather than a fabricated
 * zero-nutrient placeholder for free-text food, which would silently
 * understate a day's totals against a real ceiling rule.
 *
 * `route.params.dateKey` (owner-requested 2026-07-22) — set only when
 * reached from Tracker's day-strip on a past day, never today (see
 * TrackerScreen's "+ Add entry" handler) — backdates the logged entry via
 * `resolveLoggedAt` and shows a banner naming the day, so it's never
 * ambiguous which day's log this entry is landing in.
 */
export default function AddLogEntryScreen({ navigation, route }: Props) {
  const dateKey = route.params?.dateKey;
  const [source, setSource] = useState<Source>('food');
  const [mealSlot, setMealSlot] = useState<MealType>('breakfast');
  const [query, setQuery] = useState('');
  const [foodResults, setFoodResults] = useState<FoodSummary[]>([]);
  const [recipeResults, setRecipeResults] = useState<RecipeSummary[]>([]);
  const [selectedFood, setSelectedFood] = useState<FoodWithNutrients | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [portionScaleText, setPortionScaleText] = useState('1');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (source === 'food') {
      // Unlike the mock catalog this replaced, RealNutrientDataProvider's
      // USDA search can't "browse everything" on an empty query — the
      // backend 400s (no `query` param) rather than trying to page through
      // Branded/Foundation/SR Legacy's full corpus. Skip the request
      // entirely until the user actually types something.
      if (!query.trim()) {
        setFoodResults([]);
        return;
      }
      nutrientProvider
        .searchFoods(query)
        .then((results) => {
          if (!cancelled) setFoodResults(results);
        })
        .catch(() => {
          if (!cancelled) setFoodResults([]);
        });
    } else {
      recipeProvider.searchRecipes(query).then((results) => {
        if (!cancelled) setRecipeResults(results);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [source, query]);

  function selectSource(next: Source) {
    setSource(next);
    setSelectedFood(null);
    setSelectedRecipe(null);
    setQuery('');
  }

  async function selectFood(id: string) {
    const food = await nutrientProvider.getNutrientProfile(id);
    setSelectedFood(food);
  }

  async function selectRecipe(id: string) {
    const recipe = await recipeProvider.getRecipe(id);
    setSelectedRecipe(recipe);
  }

  const portionScale = parseFloat(portionScaleText);
  const canSubmit =
    !saving &&
    Number.isFinite(portionScale) &&
    portionScale > 0 &&
    ((source === 'food' && selectedFood !== null) || (source === 'recipe' && selectedRecipe !== null));

  async function handleSubmit() {
    if (!canSubmit) return;
    setSaving(true);
    try {
      const loggedAt = dateKey ? resolveLoggedAt(dateKey) : undefined;
      if (source === 'food' && selectedFood) {
        await logManualFoodEntry(database, {
          foodName: selectedFood.name,
          mealSlot,
          portionScale,
          perServingProfile: selectedFood.profile,
          loggedAt,
        });
      } else if (source === 'recipe' && selectedRecipe) {
        await logRecipeEntry(database, {
          recipeId: selectedRecipe.id,
          recipeName: selectedRecipe.name,
          mealSlot,
          portionScale,
          perServingProfile: selectedRecipe.profile,
          loggedAt,
        });
      }
      navigation.goBack();
    } finally {
      setSaving(false);
    }
  }

  const selected = source === 'food' ? selectedFood : selectedRecipe;

  return (
    <View style={styles.container}>
      {dateKey && (
        <View style={styles.pastDayBanner}>
          <Text style={styles.pastDayBannerText}>Logging for {fullDayLabel(dateKey)}</Text>
        </View>
      )}
      <View style={styles.segmentedControl}>
        {(['food', 'recipe'] as Source[]).map((option) => (
          <Pressable
            key={option}
            style={[styles.segment, source === option && styles.segmentActive]}
            onPress={() => selectSource(option)}
          >
            <Text style={[styles.segmentText, source === option && styles.segmentTextActive]}>
              {option === 'food' ? 'Food' : 'Recipe'}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionLabel}>Meal</Text>
      <View style={styles.chipRow}>
        {MEAL_SLOTS.map((slot) => (
          <Pressable
            key={slot}
            style={[styles.chip, mealSlot === slot && styles.chipActive]}
            onPress={() => setMealSlot(slot)}
          >
            <Text style={[styles.chipText, mealSlot === slot && styles.chipTextActive]}>{slot}</Text>
          </Pressable>
        ))}
      </View>

      {!selected ? (
        <>
          <TextInput
            style={styles.searchInput}
            placeholder={source === 'food' ? 'Search foods' : 'Search recipes'}
            value={query}
            onChangeText={setQuery}
            accessibilityLabel={source === 'food' ? 'Search foods' : 'Search recipes'}
          />
          {source === 'food' ? (
            <FlatList
              data={foodResults}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable style={styles.row} onPress={() => selectFood(item.id)}>
                  <Text style={styles.rowText}>{item.name}</Text>
                </Pressable>
              )}
              ListEmptyComponent={
                <Text style={styles.empty}>
                  {query.trim() ? 'No foods match your search.' : 'Start typing to search USDA foods.'}
                </Text>
              }
            />
          ) : (
            <FlatList
              data={recipeResults}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable style={styles.row} onPress={() => selectRecipe(item.id)}>
                  <Text style={styles.rowText}>{item.name}</Text>
                </Pressable>
              )}
              ListEmptyComponent={<Text style={styles.empty}>No recipes match your search.</Text>}
            />
          )}
        </>
      ) : (
        <View style={styles.selectedBlock}>
          <Text style={styles.selectedName}>{selected.name}</Text>
          <Pressable onPress={() => (source === 'food' ? setSelectedFood(null) : setSelectedRecipe(null))}>
            <Text style={styles.changeLink}>Change</Text>
          </Pressable>

          <Text style={styles.sectionLabel}>
            {source === 'recipe' ? 'Servings eaten' : 'Portion (x serving)'}
          </Text>
          <TextInput
            style={styles.portionInput}
            value={portionScaleText}
            onChangeText={setPortionScaleText}
            keyboardType="decimal-pad"
            accessibilityLabel="Portion scale"
          />

          <Pressable
            style={[styles.submitButton, !canSubmit && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={!canSubmit}
          >
            <Text style={styles.submitButtonText}>{saving ? 'Logging…' : 'Log entry'}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#FEFBE8' },
  pastDayBanner: { backgroundColor: '#E6F7EF', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 12 },
  pastDayBannerText: { fontSize: 13, fontWeight: '600', color: '#1B8A5A' },
  segmentedControl: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 999, borderWidth: 0.5, borderColor: '#E5E7EB', padding: 3, marginBottom: 16 },
  segment: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
  segmentActive: { backgroundColor: '#1B8A5A' },
  segmentText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  segmentTextActive: { color: '#FFFFFF' },
  sectionLabel: { fontSize: 13, fontWeight: '600', color: '#6B7280', marginBottom: 8, marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#D1D5DB' },
  chipActive: { backgroundColor: '#E6F7EF', borderColor: '#1B8A5A' },
  chipText: { fontSize: 13, textTransform: 'capitalize', color: '#1F2937' },
  chipTextActive: { color: '#1B8A5A', fontWeight: '600' },
  searchInput: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 12, fontSize: 16 },
  row: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F1' },
  rowText: { fontSize: 15 },
  empty: { textAlign: 'center', opacity: 0.6, marginTop: 24 },
  selectedBlock: { marginTop: 4 },
  selectedName: { fontSize: 18, fontWeight: '600', color: '#1F2937' },
  changeLink: { fontSize: 13, color: '#1B8A5A', marginTop: 4, marginBottom: 16 },
  portionInput: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 20, fontSize: 16, width: 120 },
  submitButton: { backgroundColor: '#1B8A5A', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  submitButtonDisabled: { opacity: 0.5 },
  submitButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
