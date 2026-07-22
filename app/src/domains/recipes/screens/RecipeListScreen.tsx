import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { database } from '../../../data';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../data/favoriteRecipes';
import { setPlannedMeal } from '../../../data/plannedMeals';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { RecipeSummary } from '../../../providers/RecipeProvider';
import FavoriteToggle from '../components/FavoriteToggle';
import MealTypeTabs, { type MealTypeTab } from '../components/MealTypeTabs';
import type { CookbookStackScreenProps } from '../../../navigation/types';

type Props = CookbookStackScreenProps<'RecipeList'>;

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);

/**
 * Full recipe corpus browse/search (Phase 4). Phase 11 adds two things
 * without changing its normal-entry behavior: a favorite toggle on every
 * row, and an optional `pickMode` (set only when reached via the Planner
 * suggestion sheet's "search directly" path) that redirects row selection
 * to filling that planner slot instead of opening Recipe Detail.
 *
 * An All/Breakfast/Lunch/Dinner/Snack tab filter (owner-requested
 * follow-up) reuses `MealTypeTabs` — the exact same control Cookbook's
 * favorites list already uses — applied client-side on top of the search
 * results, same "no new data model" reasoning as the favorites-list filter
 * it's shared with.
 *
 * A follow-up adds "+ Add to plan" to every row too, for consistency with
 * Recipe Detail/Meal Suggestion Chat's identical button — hidden in
 * `pickMode` specifically, since the whole row's own tap target already is
 * "assign this recipe to that one slot" in that mode; showing a second,
 * different add-to-plan affordance alongside it would be confusing.
 * Reached via `.navigate(...)`, not `.push(...)`, since this screen is
 * nested (CookbookStack -> MainTabs -> RootStack) and `push` can't cross
 * navigator boundaries — safe here because `AddToPlanScreen`'s own
 * data-fetch effect is keyed to its `recipeId` route param, so reusing an
 * existing instance still refreshes correctly for a different recipe.
 */
export default function RecipeListScreen({ navigation, route }: Props) {
  const pickMode = route.params?.pickMode;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<RecipeSummary[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<MealTypeTab>('all');

  useEffect(() => {
    let cancelled = false;
    recipeProvider.searchRecipes(query).then((matches) => {
      if (!cancelled) {
        setResults(matches);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [query]);

  useFocusEffect(
    useCallback(() => {
      getFavoriteRecipeIds(database).then(setFavoriteIds);
    }, [])
  );

  async function toggleFavorite(recipeId: string) {
    const next = !favoriteIds.has(recipeId);
    await setRecipeFavorited(database, recipeId, next);
    setFavoriteIds((prev) => {
      const updated = new Set(prev);
      if (next) {
        updated.add(recipeId);
      } else {
        updated.delete(recipeId);
      }
      return updated;
    });
  }

  async function selectRecipe(recipeId: string) {
    if (pickMode) {
      await setPlannedMeal(database, pickMode.plannedDate, pickMode.mealSlot, recipeId);
      navigation.navigate('Main', { screen: 'Planner' });
      return;
    }
    navigation.navigate('RecipeDetail', { recipeId });
  }

  const visibleResults = tab === 'all' ? results : results.filter((recipe) => recipe.mealType === tab);

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.searchInput}
        placeholder="Search recipes"
        value={query}
        onChangeText={setQuery}
        accessibilityLabel="Search recipes"
      />
      <MealTypeTabs value={tab} onChange={setTab} />
      <FlatList
        data={visibleResults}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable style={styles.rowBody} onPress={() => selectRecipe(item.id)}>
              <Text style={styles.recipeName}>{item.name}</Text>
              <Text style={styles.mealType}>{item.mealType}</Text>
            </Pressable>
            <View style={styles.rowActions}>
              <FavoriteToggle favorited={favoriteIds.has(item.id)} onToggle={() => toggleFavorite(item.id)} />
              {!pickMode && (
                <Pressable
                  style={styles.addToPlanButton}
                  onPress={() => navigation.navigate('AddToPlan', { recipeId: item.id })}
                  accessibilityRole="button"
                >
                  <Text style={styles.addToPlanButtonText}>+ Add to plan</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No recipes match your search.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#FEFBE8' },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    fontSize: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F1',
  },
  rowBody: { flex: 1 },
  recipeName: { fontSize: 16, fontWeight: '500' },
  mealType: { fontSize: 13, opacity: 0.6, textTransform: 'capitalize' },
  empty: { textAlign: 'center', opacity: 0.6, marginTop: 24 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addToPlanButton: { backgroundColor: '#1B8A5A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  addToPlanButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
