import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { getActiveConditionIds } from '../../../data/activeConditions';
import { getFavoriteRecipeIds } from '../../../data/favoriteRecipes';
import { getFoodPreferences } from '../../../data/foodPreferences';
import {
  getFatigueLookbackStartDate,
  getPlannedMealsForDates,
  getPlannedMealsSince,
  getPlannerWeekDates,
  setPlannedMeal,
} from '../../../data/plannedMeals';
import { evaluateNutrientProfile } from '../../../engine/evaluator';
import { filterCandidateRecipes, rankFavoritesFirst } from '../../../engine/mealSuggestionFilter';
import { computeFatigueAdjustedWeights, SmoothWeightedRoundRobin } from '../../../engine/rapidFireRanking';
import { STATUS_COLOR, STATUS_LABEL } from '../../../engine/statusPresentation';
import type { ConditionId, FitStatus } from '../../../engine/types';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { MealType, Recipe } from '../../../providers/RecipeProvider';
import type { RootStackScreenProps } from '../../../navigation/types';

type Props = RootStackScreenProps<'PlanMyWeek'>;

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);
const MEAL_SLOTS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

interface QueueSlot {
  plannedDate: string;
  mealSlot: MealType;
  topPick: Recipe | null;
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'nothing_to_plan' }
  | { kind: 'reviewing'; queue: QueueSlot[]; index: number; accepted: number; skipped: number }
  | { kind: 'done'; accepted: number; skipped: number; totalEmpty: number };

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
 * The design guide's §1.2 "Plan my week" rapid-fire mode (Phase 12) — a
 * batch variant of Phase 11's own per-slot suggestion flow: accept/skip
 * through one top suggestion per empty slot, advancing automatically,
 * rather than opening the full per-slot sheet for each. Deliberately
 * zero-LLM/zero-Bedrock-call, per the owner's explicit cost-minimization
 * decision — reuses Phase 11's exact condition-fit filter + favorited-first
 * sort (`engine/mealSuggestionFilter.ts`), then a deterministic Smooth
 * Weighted Round-Robin picker (`engine/rapidFireRanking.ts`) that favors
 * higher-ranked/favorited recipes while both avoiding back-to-back repeats
 * within one run and, via real `planned_meals` history, avoiding the same
 * recipe dominating run after run across multiple weeks.
 */
export default function PlanMyWeekScreen({ navigation }: Props) {
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [activeConditionIds, setActiveConditionIds] = useState<ConditionId[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const weekDates = getPlannerWeekDates();
      const [conditionIds, preferences, favorites, recipes, entries, recentEntries] = await Promise.all([
        getActiveConditionIds(database),
        getFoodPreferences(database),
        getFavoriteRecipeIds(database),
        loadAllRecipes(),
        getPlannedMealsForDates(database, weekDates),
        getPlannedMealsSince(database, getFatigueLookbackStartDate()),
      ]);
      if (cancelled) {
        return;
      }
      setActiveConditionIds(conditionIds);

      const filledKeys = new Set(entries.map((entry) => `${entry.plannedDate}:${entry.mealSlot}`));
      const emptySlots: { plannedDate: string; mealSlot: MealType }[] = [];
      for (const date of weekDates) {
        for (const slot of MEAL_SLOTS) {
          if (!filledKeys.has(`${date}:${slot}`)) {
            emptySlots.push({ plannedDate: date, mealSlot: slot });
          }
        }
      }

      if (emptySlots.length === 0) {
        setPhase({ kind: 'nothing_to_plan' });
        return;
      }

      const recentRecipeIds = recentEntries.map((entry) => entry.recipeId);
      const roundRobinByMealType = {} as Record<MealType, SmoothWeightedRoundRobin>;
      for (const mealType of MEAL_SLOTS) {
        const ranked = rankFavoritesFirst(
          filterCandidateRecipes(recipes, conditionIds, preferences, undefined, mealType),
          favorites
        );
        roundRobinByMealType[mealType] = new SmoothWeightedRoundRobin(
          computeFatigueAdjustedWeights(ranked, recentRecipeIds)
        );
      }

      const queue: QueueSlot[] = emptySlots.map((slot) => ({
        ...slot,
        topPick: roundRobinByMealType[slot.mealSlot].next(),
      }));

      setPhase({ kind: 'reviewing', queue, index: 0, accepted: 0, skipped: 0 });
    }

    run();
    return () => {
      cancelled = true;
    };
  }, []);

  function advance(wasAccepted: boolean) {
    setPhase((prev) => {
      if (prev.kind !== 'reviewing') {
        return prev;
      }
      const nextIndex = prev.index + 1;
      const accepted = prev.accepted + (wasAccepted ? 1 : 0);
      const skipped = prev.skipped + (wasAccepted ? 0 : 1);
      if (nextIndex >= prev.queue.length) {
        return { kind: 'done', accepted, skipped, totalEmpty: prev.queue.length };
      }
      return { ...prev, index: nextIndex, accepted, skipped };
    });
  }

  async function handleAccept() {
    if (phase.kind !== 'reviewing') {
      return;
    }
    const slot = phase.queue[phase.index];
    if (slot.topPick) {
      await setPlannedMeal(database, slot.plannedDate, slot.mealSlot, slot.topPick.id);
    }
    advance(true);
  }

  function handleSkip() {
    advance(false);
  }

  if (phase.kind === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (phase.kind === 'nothing_to_plan') {
    return (
      <View style={styles.container}>
        <View style={styles.content}>
          <Text style={styles.emptyState}>Every slot this week is already planned — nothing left to fill.</Text>
          <Pressable style={styles.primaryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.primaryButtonText}>Back to Planner</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (phase.kind === 'done') {
    const slotWord = phase.totalEmpty === 1 ? 'slot' : 'slots';
    const skippedClause = phase.skipped > 0 ? ` · ${phase.skipped} skipped` : '';
    const summary = `${phase.accepted} of ${phase.totalEmpty} ${slotWord} filled${skippedClause}.`;
    return (
      <View style={styles.container}>
        <View style={styles.content}>
          <Text style={styles.doneTitle}>All done!</Text>
          <Text style={styles.doneSummary}>{summary}</Text>
          <Pressable style={styles.primaryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.primaryButtonText}>Back to Planner</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const slot = phase.queue[phase.index];
  const status = slot.topPick ? statusOf(slot.topPick, activeConditionIds) : null;

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.progressText}>
            Slot {phase.index + 1} of {phase.queue.length}
          </Text>
          <Pressable onPress={() => navigation.goBack()} accessibilityRole="button" style={styles.exitButton}>
            <Text style={styles.exitButtonText}>Exit</Text>
          </Pressable>
        </View>

        <Text style={styles.mealSlotLabel}>
          {slot.mealSlot} · {slot.plannedDate}
        </Text>

        {slot.topPick ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{slot.topPick.name}</Text>
            {status && (
              <View style={[styles.statusPill, { backgroundColor: `${STATUS_COLOR[status]}1A` }]}>
                <Text style={[styles.cardStatus, { color: STATUS_COLOR[status] }]}>{STATUS_LABEL[status]}</Text>
              </View>
            )}
          </View>
        ) : (
          <Text style={styles.emptyState}>No recipes match your conditions/preferences for {slot.mealSlot}.</Text>
        )}

        <View style={styles.buttonsRow}>
          {slot.topPick && (
            <Pressable style={styles.acceptButton} onPress={handleAccept} accessibilityRole="button">
              <Text style={styles.acceptButtonText}>Accept</Text>
            </Pressable>
          )}
          <Pressable style={styles.skipButton} onPress={handleSkip} accessibilityRole="button">
            <Text style={styles.skipButtonText}>Skip</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEFBE8' },
  content: { padding: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  progressText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  exitButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#1B8A5A',
  },
  exitButtonText: { fontSize: 13, fontWeight: '700', color: '#1B8A5A' },
  mealSlotLabel: { fontSize: 13, color: '#6B7280', textTransform: 'capitalize', marginBottom: 16 },
  card: { backgroundColor: '#F1F5F1', borderRadius: 16, padding: 16, marginBottom: 20 },
  cardTitle: { fontSize: 18, fontWeight: '600', color: '#1F2937', marginBottom: 8 },
  statusPill: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  cardStatus: { fontSize: 12, fontWeight: '600' },
  emptyState: { fontSize: 15, opacity: 0.7, marginBottom: 20 },
  buttonsRow: { flexDirection: 'row', gap: 12 },
  acceptButton: { flex: 1, backgroundColor: '#2FA84F', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  acceptButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  skipButton: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  skipButtonText: { color: '#6B7280', fontSize: 16, fontWeight: '600' },
  doneTitle: { fontSize: 20, fontWeight: '600', color: '#1F2937', marginBottom: 8 },
  doneSummary: { fontSize: 15, color: '#6B7280', marginBottom: 20 },
  primaryButton: { backgroundColor: '#2FA84F', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  primaryButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
