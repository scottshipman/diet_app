import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { StackActions } from '@react-navigation/native';

import { database } from '../../../data';
import { getActiveConditionIds } from '../../../data/activeConditions';
import { getFoodPreferences } from '../../../data/foodPreferences';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../data/favoriteRecipes';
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
import type { MealSuggestionPick, SuggestionCandidate } from '../../../providers/MealSuggestionProvider';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { Recipe } from '../../../providers/RecipeProvider';
import { RealMealSuggestionProvider } from '../../../providers/real/RealMealSuggestionProvider';
import FavoriteToggle from '../components/FavoriteToggle';
import type { RootStackScreenProps } from '../../../navigation/types';

type Props = RootStackScreenProps<'MealSuggestionChat'>;

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);
const suggestionProvider = new RealMealSuggestionProvider();
const conditionNameById = new Map(conditionCatalog.map((c) => [c.id, c.name]));

interface RankedResult {
  recipe: Recipe;
  reason: string | null;
  status: FitStatus | null;
}

type ResultState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'no_candidates' }
  | { kind: 'suggested'; results: RankedResult[] }
  | { kind: 'fallback'; results: RankedResult[] };

async function loadAllRecipes(): Promise<Recipe[]> {
  const summaries = await recipeProvider.searchRecipes('');
  const recipes = await Promise.all(summaries.map((summary) => recipeProvider.getRecipe(summary.id)));
  return recipes.filter((recipe): recipe is Recipe => recipe !== null);
}

/**
 * Single-turn only (owner's explicit Phase 8 decision) — one query in, one
 * set of results out, no conversation history/state. Pre-filtering
 * (engine/mealSuggestionFilter.ts) always runs before any Bedrock call,
 * per this phase's own AC, and its output doubles as the fallback content
 * on any failure — there's no separate "template" fallback to reach for
 * the way Tracker's recap has one, so the deterministic candidate list
 * itself is the fallback, unranked and un-narrated but still real and
 * safe to show, per this app's "never a blank or broken-looking screen"
 * precedent from Phase 7.
 */
export default function MealSuggestionChatScreen({ navigation, route }: Props) {
  const initialQuery = route.params?.initialQuery;
  const [query, setQuery] = useState(initialQuery ?? '');
  const [state, setState] = useState<ResultState>({ kind: 'idle' });
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  // Auto-fires once when reached with a pre-filled query (Tracker's
  // "Revise your plan" link) — passes the query directly rather than
  // reading the `query` state to avoid a stale closure on first render.
  useEffect(() => {
    if (initialQuery) {
      handleAsk(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAsk(queryOverride?: string) {
    const trimmed = (queryOverride ?? query).trim();
    if (!trimmed) {
      return;
    }
    setState({ kind: 'loading' });

    const [activeConditionIds, preferences, allRecipes, favorites] = await Promise.all([
      getActiveConditionIds(database),
      getFoodPreferences(database),
      loadAllRecipes(),
      getFavoriteRecipeIds(database),
    ]);
    const typedConditionIds = activeConditionIds as ConditionId[];
    setFavoriteIds(favorites);

    const filtered = rankFavoritesFirst(filterCandidateRecipes(allRecipes, typedConditionIds, preferences), favorites);
    if (filtered.length === 0) {
      setState({ kind: 'no_candidates' });
      return;
    }
    // Shortlisted toward `trimmed` and capped — see the doc comment on
    // `shortlistCandidatesByQuery` for why this is required, not optional,
    // now that the corpus has grown well past this pipeline's original
    // 15-recipe scale.
    const candidates = shortlistCandidatesByQuery(filtered, trimmed, MAX_SUGGESTION_CANDIDATES);

    const evaluationByRecipeId = new Map(
      candidates.map((recipe) => [
        recipe.id,
        typedConditionIds.length > 0 ? evaluateNutrientProfile(recipe.profile, typedConditionIds) : null,
      ]),
    );

    const suggestionCandidates: SuggestionCandidate[] = candidates.map((recipe) => {
      const evaluation = evaluationByRecipeId.get(recipe.id) ?? null;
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

    const fallbackResults: RankedResult[] = candidates.map((recipe) => {
      const evaluation = evaluationByRecipeId.get(recipe.id) ?? null;
      const status: FitStatus | null = evaluation ? (evaluation.hasCaution ? 'caution' : 'fits') : null;
      return { recipe, reason: null, status };
    });

    try {
      const picks: MealSuggestionPick[] = await suggestionProvider.suggest({ query: trimmed, candidates: suggestionCandidates });
      const recipeById = new Map(candidates.map((recipe) => [recipe.id, recipe]));
      const results: RankedResult[] = picks
        .map((pick): RankedResult | null => {
          const recipe = recipeById.get(pick.recipeId);
          if (!recipe) {
            return null;
          }
          const evaluation = evaluationByRecipeId.get(recipe.id) ?? null;
          const status: FitStatus | null = evaluation ? (evaluation.hasCaution ? 'caution' : 'fits') : null;
          return { recipe, reason: pick.reason, status };
        })
        .filter((result): result is RankedResult => result !== null);

      setState(results.length > 0 ? { kind: 'suggested', results } : { kind: 'fallback', results: fallbackResults });
    } catch {
      setState({ kind: 'fallback', results: fallbackResults });
    }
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

  const isLoading = state.kind === 'loading';

  // Deliberately `dispatch(StackActions.popToTop())`, not `navigate('Main')`
  // — `navigate('Main')` with no nested screen specified resets MainTabs to
  // its own initialRouteName (Planner), discarding whichever tab the user
  // was actually on before this screen opened. `popToTop` instead just pops
  // every screen pushed after the root (this screen and any `AddToPlan`
  // screens on top of it), leaving the existing `Main` route's own nested
  // tab state completely untouched.
  function handleClose() {
    navigation.dispatch(StackActions.popToTop());
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topRow}>
        <Pressable onPress={handleClose} accessibilityRole="button" style={styles.closeButton}>
          <Text style={styles.closeButtonText}>Close</Text>
        </Pressable>
      </View>
      <Text style={styles.subtitle}>Try “something for dinner that won’t blow my sodium budget.”</Text>
      <TextInput
        style={styles.input}
        value={query}
        onChangeText={setQuery}
        placeholder="What are you in the mood for?"
        onSubmitEditing={() => handleAsk()}
        returnKeyType="search"
        editable={!isLoading}
      />
      <Pressable
        style={[styles.askButton, (isLoading || !query.trim()) && styles.askButtonDisabled]}
        onPress={() => handleAsk()}
        disabled={isLoading || !query.trim()}
      >
        <Text style={styles.askButtonText}>Ask</Text>
      </Pressable>

      {isLoading && <ActivityIndicator style={styles.spinner} />}

      {state.kind === 'no_candidates' && (
        <Text style={styles.emptyState}>No recipes match your active conditions and preferences right now.</Text>
      )}

      {state.kind === 'fallback' && (
        <Text style={styles.note}>Personalized suggestions aren’t available right now — here’s what fits.</Text>
      )}

      {(state.kind === 'suggested' || state.kind === 'fallback') &&
        state.results.map(({ recipe, reason, status }) => (
          <View key={recipe.id} style={styles.card}>
            <Pressable onPress={() => navigation.navigate('RecipeDetail', { recipeId: recipe.id })}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{recipe.name}</Text>
                {status && (
                  <View style={[styles.statusPill, { backgroundColor: `${STATUS_COLOR[status]}1A` }]}>
                    <Text style={[styles.cardStatus, { color: STATUS_COLOR[status] }]}>{STATUS_LABEL[status]}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.cardMeta}>{recipe.mealType}</Text>
              {reason && <Text style={styles.cardReason}>{reason}</Text>}
            </Pressable>
            <View style={styles.cardFooter}>
              <FavoriteToggle favorited={favoriteIds.has(recipe.id)} onToggle={() => toggleFavorite(recipe.id)} size="large" />
              <Pressable
                style={styles.addToPlanButton}
                onPress={() => navigation.push('AddToPlan', { recipeId: recipe.id })}
                accessibilityRole="button"
              >
                <Text style={styles.addToPlanButtonText}>+ Add to plan</Text>
              </Pressable>
            </View>
          </View>
        ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 20 },
  topRow: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 8 },
  closeButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#1B8A5A',
  },
  closeButtonText: { fontSize: 13, fontWeight: '700', color: '#1B8A5A' },
  subtitle: { fontSize: 14, opacity: 0.7, marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 12,
  },
  askButton: { backgroundColor: '#2FA84F', borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginBottom: 16 },
  askButtonDisabled: { opacity: 0.5 },
  askButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  spinner: { marginBottom: 16 },
  emptyState: { fontSize: 15, opacity: 0.7 },
  note: { fontSize: 13, opacity: 0.6, marginBottom: 12 },
  card: {
    backgroundColor: '#F1F5F1',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  cardStatus: { fontSize: 12, fontWeight: '600' },
  cardMeta: { fontSize: 13, opacity: 0.6, textTransform: 'capitalize', marginBottom: 6 },
  cardReason: { fontSize: 14, opacity: 0.85, lineHeight: 20 },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 0.5,
    borderTopColor: '#D9E0DC',
  },
  addToPlanButton: { backgroundColor: '#1B8A5A', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9 },
  addToPlanButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
