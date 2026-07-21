import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../data/favoriteRecipes';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import type { Recipe } from '../../../providers/RecipeProvider';
import FavoriteToggle from '../components/FavoriteToggle';
import type { CookbookStackScreenProps } from '../../../navigation/types';

type Props = CookbookStackScreenProps<'CookbookHome'>;

const recipeProvider = new SeedRecipeProvider();

/**
 * Phase 11 — real favorited recipes, replacing the Phase 4 placeholder
 * ("Saved recipes land once favoriting is built"). "Browse recipes" and
 * "Ask for a suggestion" stay as secondary entry points into the full
 * corpus/LLM-suggestion flow, unchanged from Phases 4/8.
 */
export default function CookbookScreen({ navigation }: Props) {
  const [favorites, setFavorites] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Cookbook</Text>

      {!loading && favorites.length === 0 && (
        <Text style={styles.body}>No favorites yet — heart a recipe anywhere in the app to save it here.</Text>
      )}

      {favorites.map((recipe) => (
        <View key={recipe.id} style={styles.recipeRow}>
          <Pressable
            style={styles.recipeRowBody}
            onPress={() => navigation.navigate('RecipeDetail', { recipeId: recipe.id })}
          >
            <Text style={styles.recipeName}>{recipe.name}</Text>
            <Text style={styles.recipeMeta}>{recipe.mealType}</Text>
          </Pressable>
          <FavoriteToggle favorited onToggle={() => unfavorite(recipe.id)} />
        </View>
      ))}

      <Pressable style={styles.link} onPress={() => navigation.navigate('RecipeList')}>
        <Text style={styles.linkText}>Browse recipes</Text>
      </Pressable>
      <Pressable style={styles.link} onPress={() => navigation.navigate('MealSuggestionChat')}>
        <Text style={styles.linkText}>Ask for a suggestion</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 24, gap: 8, backgroundColor: '#FEFBE8' },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: 15, opacity: 0.7, marginBottom: 16 },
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
  link: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#F1F5F1', marginTop: 8 },
  linkText: { fontSize: 16 },
});
