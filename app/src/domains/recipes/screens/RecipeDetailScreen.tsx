import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { getActiveConditionIds } from '../../../data/activeConditions';
import { getFavoriteRecipeIds, setRecipeFavorited } from '../../../data/favoriteRecipes';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { Recipe } from '../../../providers/RecipeProvider';
import { RealExplanationProvider } from '../../../providers/real/RealExplanationProvider';
import { evaluateNutrientProfile } from '../../../engine/evaluator';
import { buildConditionFacts } from '../../../engine/explanationFacts';
import { STATUS_COLOR, STATUS_LABEL } from '../../../engine/statusPresentation';
import type { ConditionId } from '../../../engine/types';
import { conditions as conditionCatalog } from '../../../content';
import FavoriteToggle from '../components/FavoriteToggle';
import type { RootStackScreenProps } from '../../../navigation/types';

type Props = RootStackScreenProps<'RecipeDetail'>;

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);
const explanationProvider = new RealExplanationProvider();
const conditionNameById = new Map(conditionCatalog.map((c) => [c.id, c.name]));

export default function RecipeDetailScreen({ route, navigation }: Props) {
  const recipeId = route.params?.recipeId;

  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loadingRecipe, setLoadingRecipe] = useState(true);
  const [activeConditionIds, setActiveConditionIds] = useState<ConditionId[]>([]);
  const [loadingConditions, setLoadingConditions] = useState(true);
  const [narration, setNarration] = useState<string | null>(null);
  const [favorited, setFavorited] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingRecipe(true);

    if (!recipeId) {
      setRecipe(null);
      setLoadingRecipe(false);
      return;
    }

    recipeProvider.getRecipe(recipeId).then((result) => {
      if (!cancelled) {
        setRecipe(result);
        setLoadingRecipe(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [recipeId]);

  useEffect(() => {
    let cancelled = false;
    if (!recipeId) {
      setFavorited(false);
      return;
    }
    getFavoriteRecipeIds(database).then((ids) => {
      if (!cancelled) {
        setFavorited(ids.has(recipeId));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [recipeId]);

  async function toggleFavorite() {
    if (!recipeId) {
      return;
    }
    const next = !favorited;
    setFavorited(next);
    await setRecipeFavorited(database, recipeId, next);
  }

  useEffect(() => {
    let cancelled = false;
    getActiveConditionIds(database).then((ids) => {
      if (!cancelled) {
        setActiveConditionIds(ids);
        setLoadingConditions(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const evaluation =
    recipe && activeConditionIds.length > 0 ? evaluateNutrientProfile(recipe.profile, activeConditionIds) : null;
  const facts = evaluation ? buildConditionFacts(evaluation, conditionNameById) : [];
  const factsKey = JSON.stringify(facts);

  // Automatic-on-view, cached-per-input, silent-fallback-on-failure — all
  // per the owner's explicit Phase 7 decisions. No loading state: the
  // narration simply appears once ready, and the facts below (already
  // rendered synchronously, unchanged from Phase 4) are never blocked on
  // this network call. Must run before the loading/not-found early returns
  // below (Rules of Hooks — every hook has to run on every render).
  useEffect(() => {
    if (facts.length === 0) {
      setNarration(null);
      return;
    }
    let cancelled = false;
    explanationProvider
      .explain({ kind: 'recipe_fit', facts })
      .then((text) => {
        if (!cancelled) {
          setNarration(text);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNarration(null);
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [factsKey]);

  if (loadingRecipe || loadingConditions) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!recipe) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Recipe not found</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>{recipe.name}</Text>
        <FavoriteToggle favorited={favorited} onToggle={toggleFavorite} size="large" />
      </View>
      <Text style={styles.description}>{recipe.description}</Text>
      <Text style={styles.meta}>
        {recipe.mealType} · {recipe.servings} serving{recipe.servings === 1 ? '' : 's'}
      </Text>

      <Pressable
        style={styles.addToPlanButton}
        onPress={() => navigation.push('AddToPlan', { recipeId: recipe.id })}
        accessibilityRole="button"
      >
        <Text style={styles.addToPlanButtonText}>+ Add to plan</Text>
      </Pressable>

      <Text style={styles.sectionHeading}>Ingredients</Text>
      {recipe.ingredients.map((ingredient) => (
        <Text key={`${ingredient.name}-${ingredient.unit}`} style={styles.listItem}>
          {`• ${ingredient.quantity} ${ingredient.unit} ${ingredient.name}`}
        </Text>
      ))}

      <Text style={styles.sectionHeading}>Instructions</Text>
      {recipe.instructions.map((step, index) => (
        <Text key={step} style={styles.listItem}>{`${index + 1}. ${step}`}</Text>
      ))}

      <Text style={styles.sectionHeading}>Condition fit</Text>
      {narration && (
        <View style={styles.narrationBox}>
          <Text style={styles.narrationText}>{narration}</Text>
        </View>
      )}
      {!evaluation ? (
        <Text style={styles.emptyState}>Add your conditions in Settings to see fit status for this recipe.</Text>
      ) : (
        evaluation.perCondition.map((conditionEval) => (
          <View key={conditionEval.conditionId} style={styles.conditionBlock}>
            <View style={[styles.conditionPill, { backgroundColor: `${STATUS_COLOR[conditionEval.status]}1A` }]}>
              <Text style={[styles.conditionName, { color: STATUS_COLOR[conditionEval.status] }]}>
                {(conditionNameById.get(conditionEval.conditionId) ?? conditionEval.conditionId)}:{' '}
                {STATUS_LABEL[conditionEval.status]}
              </Text>
            </View>
            {conditionEval.ruleEvaluations
              .filter((rule) => rule.status !== 'not_evaluated')
              .map((rule) => (
                <Text key={rule.ruleId} style={styles.fact}>
                  {rule.fact}
                </Text>
              ))}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FEFBE8' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 4, flexShrink: 1 },
  description: { fontSize: 15, opacity: 0.8, marginBottom: 4 },
  meta: { fontSize: 13, opacity: 0.6, marginBottom: 16, textTransform: 'capitalize' },
  addToPlanButton: {
    backgroundColor: '#1B8A5A',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  addToPlanButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  sectionHeading: { fontSize: 17, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  listItem: { fontSize: 15, marginBottom: 4 },
  emptyState: { fontSize: 15, opacity: 0.7 },
  conditionBlock: { marginBottom: 14 },
  conditionPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start', marginBottom: 4 },
  conditionName: { fontSize: 16, fontWeight: '600' },
  fact: { fontSize: 14, opacity: 0.8, marginBottom: 2 },
  narrationBox: { backgroundColor: '#E6F7EF', borderRadius: 12, padding: 12, marginBottom: 14 },
  narrationText: { fontSize: 14, color: '#1F2937', lineHeight: 20 },
});
