import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { database } from '../../../data';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../data/favoriteRecipes';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { Recipe } from '../../../providers/RecipeProvider';
import FavoriteToggle from '../components/FavoriteToggle';
import MealTypeTabs, { type MealTypeTab } from '../components/MealTypeTabs';
import type { CookbookStackScreenProps } from '../../../navigation/types';

type Props = CookbookStackScreenProps<'CookbookHome'>;

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);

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
 *
 * Owner-requested 2026-07-22: a background image (same `ImageBackground`
 * pattern as `WelcomeScreen`/`SettingsScreen`) plus a three-region layout
 * (fixed header, scrolling middle, fixed footer) rather than one big
 * `ScrollView` — with enough favorites, the old single-scroll layout could
 * push "Browse recipes"/"Ask for a suggestion" below the fold entirely.
 * Now only the favorites list scrolls; the title/tabs and the "Find
 * recipes to add" section stay pinned and always reachable, and the
 * background image covers the whole screen and never moves (it's the
 * outer container, not scroll content) — header/footer are transparent,
 * not an opaque panel, so the image shows through everywhere, not just
 * behind the scrolling list. A full-bleed cream `scrim` (same technique as
 * `WelcomeScreen`'s dark scrim, just tinted to this screen's own light
 * palette instead) mutes the busy collage so it reads as atmosphere behind
 * the UI rather than competing with it — plus a small translucent card
 * behind the remaining bare-text element ("Find recipes to add" heading;
 * the empty-favorites message has its own emptyCard) for guaranteed
 * contrast the scrim alone doesn't promise. Every other element (tabs,
 * recipe rows) already has its own solid white background from before
 * this feature, so needs no separate treatment.
 *
 * The Browse/Ask footer buttons (owner-requested 2026-07-22 follow-up)
 * were condensed from two stacked full-width description cards into one
 * side-by-side icon+label row — the fixed footer's whole point is to stay
 * out of the way of the scrolling favorites list above it, so a shorter
 * description-free version now that they're compact buttons, not
 * discovery cards, trims the fixed vertical space they claim.
 *
 * No in-body "Cookbook" title (owner-requested 2026-07-22 follow-up,
 * applied to all 5 tab screens) — `CookbookStack`'s native header already
 * shows it, so a second one directly below was pure redundancy costing
 * vertical space.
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
    <ImageBackground
      source={require('../../../../assets/cookbook-background.jpg')}
      style={styles.background}
      resizeMode="cover"
    >
      <View style={styles.scrim} />

      <View style={styles.header}>
        {favorites.length > 0 && <MealTypeTabs value={tab} onChange={setTab} />}
      </View>

      <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scrollContent}>
        {!loading && favorites.length === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.body}>No favorites yet — heart a recipe anywhere in the app to save it here.</Text>
          </View>
        )}

        {favorites.length > 0 && visibleFavorites.length === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.body}>No favorited {tab} recipes yet.</Text>
          </View>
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
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.sectionHeadingCard}>
          <Text style={styles.sectionHeading}>Find recipes to add</Text>
        </View>

        <View style={styles.actionsRow}>
          <Pressable style={styles.actionButton} onPress={() => navigation.navigate('RecipeList')}>
            <Ionicons name="compass-outline" size={18} color="#1B8A5A" />
            <Text style={styles.actionButtonText}>Browse recipes</Text>
          </Pressable>

          <Pressable style={styles.actionButton} onPress={() => navigation.navigate('MealSuggestionChat')}>
            <Ionicons name="sparkles-outline" size={18} color="#1B8A5A" />
            <Text style={styles.actionButtonText}>Ask for a suggestion</Text>
          </Pressable>
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255, 251, 232, 0.6)' },
  header: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 8 },
  scrollArea: { flex: 1 },
  scrollContent: { flexGrow: 1, padding: 24, paddingTop: 8, gap: 8 },
  emptyCard: {
    backgroundColor: 'rgba(255, 251, 232, 0.92)',
    borderRadius: 12,
    padding: 14,
  },
  body: { fontSize: 15, opacity: 0.8 },
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 24 },
  sectionHeadingCard: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 251, 232, 0.92)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 4,
  },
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
  sectionHeading: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  actionsRow: { flexDirection: 'row', gap: 10 },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#1B8A5A',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 8,
  },
  actionButtonText: { fontSize: 13, fontWeight: '600', color: '#1B8A5A', flexShrink: 1, textAlign: 'center' },
});
