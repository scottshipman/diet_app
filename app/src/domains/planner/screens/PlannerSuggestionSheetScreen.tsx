import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { getActiveConditionIds } from '../../../data/activeConditions';
import { getFoodPreferences } from '../../../data/foodPreferences';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../data/favoriteRecipes';
import { setPlannedMeal } from '../../../data/plannedMeals';
import { conditions as conditionCatalog } from '../../../content';
import { evaluateNutrientProfile } from '../../../engine/evaluator';
import { buildConditionFacts } from '../../../engine/explanationFacts';
import {
  MAX_SUGGESTION_CANDIDATES,
  filterCandidateRecipes,
  rankFavoritesFirst,
  shortlistCandidatesByQuery,
} from '../../../engine/mealSuggestionFilter';
import { STATUS_COLOR, STATUS_LABEL } from '../../../engine/statusPresentation';
import type { ConditionId, FitStatus } from '../../../engine/types';
import FavoriteToggle from '../../recipes/components/FavoriteToggle';
import type { MealSuggestionPick, SuggestionCandidate } from '../../../providers/MealSuggestionProvider';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { Recipe } from '../../../providers/RecipeProvider';
import { RealMealSuggestionProvider } from '../../../providers/real/RealMealSuggestionProvider';
import type { RootStackScreenProps } from '../../../navigation/types';

type Props = RootStackScreenProps<'PlannerSuggestionSheet'>;

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);
const suggestionProvider = new RealMealSuggestionProvider();
const conditionNameById = new Map(conditionCatalog.map((c) => [c.id, c.name]));

const MEAL_SLOT_LABEL: Record<string, string> = {
  breakfast: 'breakfast',
  lunch: 'lunch',
  dinner: 'dinner',
  snack: 'a snack',
};

interface RankedResult {
  recipe: Recipe;
  reason: string | null;
  status: FitStatus | null;
}

type Tab = 'suggest' | 'search' | 'cookbook';

type SuggestState =
  | { kind: 'loading' }
  | { kind: 'no_candidates' }
  | { kind: 'suggested'; results: RankedResult[] }
  | { kind: 'fallback'; results: RankedResult[] };

async function loadAllRecipes(): Promise<Recipe[]> {
  const summaries = await recipeProvider.searchRecipes('');
  const recipes = await Promise.all(summaries.map((summary) => recipeProvider.getRecipe(summary.id)));
  return recipes.filter((recipe): recipe is Recipe => recipe !== null);
}

function statusOf(recipe: Recipe, activeConditionIds: ConditionId[]): FitStatus | null {
  if (activeConditionIds.length === 0) {
    return null;
  }
  const evaluation = evaluateNutrientProfile(recipe.profile, activeConditionIds);
  return evaluation.hasCaution ? 'caution' : 'fits';
}

/**
 * The design guide's §1.2 per-slot suggestion sheet (Phase 11) — reuses
 * Phase 8's exact suggestion engine (`filterCandidateRecipes` +
 * `RealMealSuggestionProvider`), hard-filtered to the tapped slot's own
 * meal type, plus Phase 11's favorite-first sort. Presented as a root-
 * level modal over the Planner grid (see navigation/types.ts) rather than
 * a real bottom-sheet library — no such dependency exists in this app yet
 * and Phase 8 already established the modal-as-sheet pattern.
 *
 * Unlike MealSuggestionChatScreen's free-text chat, this auto-runs on
 * mount with a synthesized query for the slot's meal type — the design
 * guide's own framing is "tap a slot, suggestions appear," no typing step.
 */
export default function PlannerSuggestionSheetScreen({ route, navigation }: Props) {
  const { plannedDate, mealSlot } = route.params;
  const [tab, setTab] = useState<Tab>('suggest');
  const [suggestState, setSuggestState] = useState<SuggestState>({ kind: 'loading' });
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [allRecipes, setAllRecipes] = useState<Recipe[]>([]);
  const [activeConditionIds, setActiveConditionIds] = useState<ConditionId[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const [conditionIds, preferences, favorites, recipes] = await Promise.all([
        getActiveConditionIds(database),
        getFoodPreferences(database),
        getFavoriteRecipeIds(database),
        loadAllRecipes(),
      ]);
      if (cancelled) {
        return;
      }
      setActiveConditionIds(conditionIds);
      setFavoriteIds(favorites);
      setAllRecipes(recipes);

      const filtered = rankFavoritesFirst(
        filterCandidateRecipes(recipes, conditionIds, preferences, undefined, mealSlot),
        favorites,
      );
      if (filtered.length === 0) {
        setSuggestState({ kind: 'no_candidates' });
        return;
      }
      const synthesizedQuery = `Suggest something for ${MEAL_SLOT_LABEL[mealSlot] ?? mealSlot}.`;
      // Same required cap as MealSuggestionChatScreen — see
      // shortlistCandidatesByQuery's doc comment. This screen's synthesized
      // query isn't meant to keyword-match anything (mealType is already
      // hard-filtered above), so this mostly just bounds the list, still
      // favorites-first.
      const candidates = shortlistCandidatesByQuery(filtered, synthesizedQuery, MAX_SUGGESTION_CANDIDATES);

      const suggestionCandidates: SuggestionCandidate[] = candidates.map((recipe) => {
        const evaluation = conditionIds.length > 0 ? evaluateNutrientProfile(recipe.profile, conditionIds) : null;
        return {
          id: recipe.id,
          name: recipe.name,
          mealType: recipe.mealType,
          description: recipe.description,
          facts: evaluation ? buildConditionFacts(evaluation, conditionNameById) : [],
          timeBand: recipe.timeBand,
          equipment: recipe.equipment,
        };
      });

      const fallbackResults: RankedResult[] = candidates.map((recipe) => ({
        recipe,
        reason: null,
        status: statusOf(recipe, conditionIds),
      }));

      try {
        const picks: MealSuggestionPick[] = await suggestionProvider.suggest({
          query: synthesizedQuery,
          candidates: suggestionCandidates,
        });
        if (cancelled) {
          return;
        }
        const recipeById = new Map(candidates.map((recipe) => [recipe.id, recipe]));
        const results: RankedResult[] = picks
          .map((pick): RankedResult | null => {
            const recipe = recipeById.get(pick.recipeId);
            if (!recipe) {
              return null;
            }
            return { recipe, reason: pick.reason, status: statusOf(recipe, conditionIds) };
          })
          .filter((result): result is RankedResult => result !== null);

        setSuggestState(results.length > 0 ? { kind: 'suggested', results } : { kind: 'fallback', results: fallbackResults });
      } catch {
        if (!cancelled) {
          setSuggestState({ kind: 'fallback', results: fallbackResults });
        }
      }
    }

    run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plannedDate, mealSlot]);

  async function pick(recipeId: string) {
    await setPlannedMeal(database, plannedDate, mealSlot, recipeId);
    navigation.goBack();
  }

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

  const favoriteRecipes = allRecipes.filter((recipe) => favoriteIds.has(recipe.id));

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.tabRow}>
        {(
          [
            ['suggest', 'Suggestions'],
            ['search', 'Search'],
            ['cookbook', 'Cookbook'],
          ] as [Tab, string][]
        ).map(([value, label]) => (
          <Pressable
            key={value}
            style={[styles.tab, tab === value && styles.tabActive]}
            onPress={() => setTab(value)}
          >
            <Text style={[styles.tabText, tab === value && styles.tabTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'suggest' && (
        <>
          {suggestState.kind === 'loading' && <ActivityIndicator style={styles.spinner} />}
          {suggestState.kind === 'no_candidates' && (
            <Text style={styles.emptyState}>No recipes match your active conditions and preferences right now.</Text>
          )}
          {suggestState.kind === 'fallback' && (
            <Text style={styles.note}>Personalized suggestions aren’t available right now — here’s what fits.</Text>
          )}
          {(suggestState.kind === 'suggested' || suggestState.kind === 'fallback') &&
            suggestState.results.map(({ recipe, reason, status }) => (
              <View key={recipe.id} style={styles.card}>
                <Pressable style={styles.cardBody} onPress={() => pick(recipe.id)}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardTitle}>{recipe.name}</Text>
                    {status && (
                      <View style={[styles.statusPill, { backgroundColor: `${STATUS_COLOR[status]}1A` }]}>
                        <Text style={[styles.cardStatus, { color: STATUS_COLOR[status] }]}>{STATUS_LABEL[status]}</Text>
                      </View>
                    )}
                  </View>
                  {reason && <Text style={styles.cardReason}>{reason}</Text>}
                </Pressable>
                <FavoriteToggle favorited={favoriteIds.has(recipe.id)} onToggle={() => toggleFavorite(recipe.id)} />
              </View>
            ))}
        </>
      )}

      {tab === 'search' && (
        <View style={styles.searchPane}>
          <Text style={styles.note}>Skip suggestions and browse the full recipe corpus instead.</Text>
          <Pressable
            style={styles.searchButton}
            onPress={() =>
              navigation.navigate('Main', {
                screen: 'Cookbook',
                params: { screen: 'RecipeList', params: { pickMode: { plannedDate, mealSlot } } },
              })
            }
          >
            <Text style={styles.searchButtonText}>Search full recipe corpus</Text>
          </Pressable>
        </View>
      )}

      {tab === 'cookbook' && (
        <>
          {favoriteRecipes.length === 0 ? (
            <Text style={styles.emptyState}>No favorites yet — heart a recipe to save it here.</Text>
          ) : (
            favoriteRecipes.map((recipe) => (
              <View key={recipe.id} style={styles.card}>
                <Pressable style={styles.cardBody} onPress={() => pick(recipe.id)}>
                  <Text style={styles.cardTitle}>{recipe.name}</Text>
                  <Text style={styles.cardMeta}>{recipe.mealType}</Text>
                </Pressable>
                <FavoriteToggle favorited onToggle={() => toggleFavorite(recipe.id)} />
              </View>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 20 },
  tabRow: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 999, borderWidth: 0.5, borderColor: '#E5E7EB', padding: 3, marginBottom: 16 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
  tabActive: { backgroundColor: '#2FA84F' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  tabTextActive: { color: '#FFFFFF' },
  spinner: { marginBottom: 16 },
  emptyState: { fontSize: 15, opacity: 0.7 },
  note: { fontSize: 13, opacity: 0.6, marginBottom: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    backgroundColor: '#F1F5F1',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    gap: 8,
  },
  cardBody: { flex: 1 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  cardStatus: { fontSize: 12, fontWeight: '600' },
  cardMeta: { fontSize: 13, opacity: 0.6, textTransform: 'capitalize', marginTop: 2 },
  cardReason: { fontSize: 14, opacity: 0.85, lineHeight: 20, marginTop: 4 },
  searchPane: { alignItems: 'flex-start' },
  searchButton: { backgroundColor: '#2FA84F', borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18 },
  searchButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
