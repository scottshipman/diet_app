import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../data/favoriteRecipes';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import type { MealType, Recipe } from '../../../providers/RecipeProvider';
import FavoriteToggle from '../components/FavoriteToggle';
import type { CookbookStackScreenProps } from '../../../navigation/types';

type Props = CookbookStackScreenProps<'CookbookHome'>;

const recipeProvider = new SeedRecipeProvider();

type MealTypeTab = 'all' | MealType;
const TABS: [MealTypeTab, string][] = [
  ['all', 'All'],
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['dinner', 'Dinner'],
  ['snack', 'Snack'],
];

/**
 * Phase 11 — real favorited recipes, replacing the Phase 4 placeholder
 * ("Saved recipes land once favoriting is built"). "Browse recipes" and
 * "Ask for a suggestion" stay as secondary entry points into the full
 * corpus/LLM-suggestion flow, unchanged from Phases 4/8.
 *
 * A simple by-meal-type tab filter (owner-requested follow-up) keeps a
 * growing favorites list organized — a client-side filter over the
 * already-loaded list, no new data/sorting model needed.
 *
 * A later follow-up adds "+ Add to plan" to every favorited row too, for
 * consistency with Recipe Detail/Meal Suggestion Chat/Recipe List's
 * identical button. Reached via `.navigate(...)`, not `.push(...)` — this
 * screen is nested (CookbookStack -> MainTabs -> RootStack) and `push`
 * can't cross navigator boundaries; safe here since `AddToPlanScreen`'s
 * own data-fetch effect is keyed to its `recipeId` route param.
 */
export default function CookbookScreen({ navigation }: Props) {
  const [favorites, setFavorites] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<MealTypeTab>('all');

  const load = useCallback(async () => {
    const favoriteIds = await getFavoriteRecipeIds(database);
    const recipes = await Promise.all([...favoriteIds].map((id) => recipeProvider.getRecipe(id)));
    setFavorites(recipes.filter((recipe): recipe is Recipe => recipe !== null));
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  async function unfavorite(recipeId: string) {
    await setRecipeFavorited(database, recipeId, false);
    load();
  }

  const visibleFavorites = tab === 'all' ? favorites : favorites.filter((recipe) => recipe.mealType === tab);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Cookbook</Text>

      {!loading && favorites.length === 0 && (
        <Text style={styles.body}>No favorites yet — heart a recipe anywhere in the app to save it here.</Text>
      )}

      {favorites.length > 0 && (
        <View style={styles.tabRow}>
          {TABS.map(([value, label]) => (
            <Pressable
              key={value}
              style={[styles.tab, tab === value && styles.tabActive]}
              onPress={() => setTab(value)}
            >
              <Text style={[styles.tabText, tab === value && styles.tabTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {favorites.length > 0 && visibleFavorites.length === 0 && (
        <Text style={styles.body}>No favorited {tab} recipes yet.</Text>
      )}

      {visibleFavorites.map((recipe) => (
        <View key={recipe.id} style={styles.recipeRow}>
          <Pressable
            style={styles.recipeRowBody}
            onPress={() => navigation.navigate('RecipeDetail', { recipeId: recipe.id })}
          >
            <Text style={styles.recipeName}>{recipe.name}</Text>
            <Text style={styles.recipeMeta}>{recipe.mealType}</Text>
          </Pressable>
          <View style={styles.rowActions}>
            <FavoriteToggle favorited onToggle={() => unfavorite(recipe.id)} />
            <Pressable
              style={styles.addToPlanButton}
              onPress={() => navigation.navigate('AddToPlan', { recipeId: recipe.id })}
              accessibilityRole="button"
            >
              <Text style={styles.addToPlanButtonText}>+ Add to plan</Text>
            </Pressable>
          </View>
        </View>
      ))}

      <Text style={styles.sectionHeading}>Find recipes to add</Text>

      <Pressable style={styles.optionCard} onPress={() => navigation.navigate('RecipeList')}>
        <View style={styles.optionTextBlock}>
          <Text style={styles.optionTitle}>Browse recipes</Text>
          <Text style={styles.optionDescription}>Search the full recipe corpus and heart any you like.</Text>
        </View>
        <Text style={styles.optionChevron}>›</Text>
      </Pressable>

      <Pressable style={styles.optionCard} onPress={() => navigation.navigate('MealSuggestionChat')}>
        <View style={styles.optionTextBlock}>
          <Text style={styles.optionTitle}>Ask for a suggestion</Text>
          <Text style={styles.optionDescription}>Describe what you're craving and get a personalized pick.</Text>
        </View>
        <Text style={styles.optionChevron}>›</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, gap: 8, backgroundColor: '#FEFBE8' },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: 15, opacity: 0.7, marginBottom: 16 },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    borderWidth: 0.5,
    borderColor: '#E5E7EB',
    padding: 3,
    marginBottom: 12,
  },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
  tabActive: { backgroundColor: '#2FA84F' },
  tabText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  tabTextActive: { color: '#FFFFFF' },
  recipeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 0.5,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  recipeRowBody: { flex: 1 },
  recipeName: { fontSize: 15, fontWeight: '500', color: '#1F2937' },
  recipeMeta: { fontSize: 12, color: '#6B7280', textTransform: 'capitalize', marginTop: 2 },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addToPlanButton: { backgroundColor: '#1B8A5A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  addToPlanButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  sectionHeading: { fontSize: 13, fontWeight: '600', color: '#6B7280', marginTop: 12, marginBottom: 4 },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#1B8A5A',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginTop: 8,
  },
  optionTextBlock: { flex: 1, paddingRight: 8 },
  optionTitle: { fontSize: 15, fontWeight: '600', color: '#1B8A5A' },
  optionDescription: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  optionChevron: { fontSize: 20, fontWeight: '600', color: '#1B8A5A' },
});
