import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { getActiveConditionIds } from '../../../data/activeConditions';
import {
  deleteFoodLogEntry,
  getFoodLogEntriesInRange,
  getRollingWeekRange,
  getTodayRange,
  logRecipeEntry,
  type FoodLogEntrySummary,
} from '../../../data/foodLog';
import { getPlannedMealsForDates, getPlannerWeekDates, type PlannedMealEntry } from '../../../data/plannedMeals';
import { getUserSymptomEntries } from '../../../data/userSymptoms';
import { EMPTY_NUTRIENT_PROFILE, scaleNutrientProfile, sumNutrientProfiles } from '../../../engine/aggregate';
import { evaluateNutrientProfile } from '../../../engine/evaluator';
import { buildConditionFacts, buildMicronutrientFacts } from '../../../engine/explanationFacts';
import { buildMicronutrientGrid, mergeSymptomCorrelationsIntoGrid } from '../../../engine/micronutrients';
import { buildTrackerRecap, findNotableNutritionConcern } from '../../../engine/recap';
import { buildSymptomCorrelationNote, evaluateSymptomCorrelations } from '../../../engine/symptomCorrelation';
import type { ConditionId } from '../../../engine/types';
import { conditions as conditionCatalog, symptomLibrary } from '../../../content';
import type { MainTabScreenProps } from '../../../navigation/types';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { Recipe } from '../../../providers/RecipeProvider';
import { RealExplanationProvider } from '../../../providers/real/RealExplanationProvider';
import RedFlagBanner from '../components/RedFlagBanner';
import TrackerSummaryPanel from '../components/TrackerSummaryPanel';

const explanationProvider = new RealExplanationProvider();
const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);

type Props = MainTabScreenProps<'Tracker'>;

const conditionNameById = new Map(conditionCatalog.map((c) => [c.id, c.name]));
const symptomNameById = new Map(symptomLibrary.map((s) => [s.id, s.name]));

type Period = 'Day' | 'Week';

/**
 * Distinct calendar days (local time) represented among `entries` — the
 * design guide's "consistency" stat (§1.3 item 1), always computed over
 * the full rolling 7-day window regardless of which period (Day/Week) is
 * currently selected — the mockup shows it alongside the Day toggle too.
 */
function countDaysTracked(entries: FoodLogEntrySummary[]): number {
  const days = new Set(entries.map((e) => e.loggedAt.toDateString()));
  return days.size;
}

export default function TrackerScreen({ navigation }: Props) {
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>('Day');
  const [activeConditionIds, setActiveConditionIds] = useState<ConditionId[]>([]);
  const [weekEntries, setWeekEntries] = useState<FoodLogEntrySummary[]>([]);
  const [loggedSymptomIds, setLoggedSymptomIds] = useState<string[]>([]);
  const [narration, setNarration] = useState<string | null>(null);
  const [todayPlannedMeals, setTodayPlannedMeals] = useState<PlannedMealEntry[]>([]);
  const [plannedRecipesById, setPlannedRecipesById] = useState<Map<string, Recipe>>(new Map());
  const [addingPlannedMealId, setAddingPlannedMealId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const now = new Date();
    const { start, end } = getRollingWeekRange(now);
    const todayKey = getPlannerWeekDates(now)[0];
    const [ids, entries, symptomEntries, plannedToday] = await Promise.all([
      getActiveConditionIds(database),
      getFoodLogEntriesInRange(database, start, end),
      getUserSymptomEntries(database),
      getPlannedMealsForDates(database, [todayKey]),
    ]);
    setActiveConditionIds(ids);
    setWeekEntries(entries);
    setLoggedSymptomIds(symptomEntries.map((e) => e.symptomId));
    setTodayPlannedMeals(plannedToday);

    const uniqueRecipeIds = [...new Set(plannedToday.map((p) => p.recipeId))];
    const recipes = await Promise.all(uniqueRecipeIds.map((id) => recipeProvider.getRecipe(id)));
    setPlannedRecipesById(new Map(recipes.filter((r): r is Recipe => r !== null).map((r) => [r.id, r])));
    setLoading(false);
  }, []);

  // Refetch every time the Tracker tab regains focus — in particular right
  // after AddLogEntryScreen navigates back, so a new entry shows up without
  // a manual pull-to-refresh.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const { start: todayStart } = getTodayRange();
  const todayEntries = weekEntries.filter((e) => e.loggedAt >= todayStart);

  // A planned meal (Phase 11's Planner grid) still needing the one-tap
  // "I ate this" per the design guide's §1.3 logging entry points — once
  // logged (matched by recipeId against today's actual entries), it drops
  // off this list. The plan itself is untouched either way: planned vs.
  // logged stay two independent facts, per that same section's framing.
  const loggedRecipeIdsToday = new Set(todayEntries.map((e) => e.recipeId).filter((id): id is string => !!id));
  const pendingPlannedMeals = todayPlannedMeals.filter((p) => !loggedRecipeIdsToday.has(p.recipeId));

  const weekTotal = sumNutrientProfiles(weekEntries.map((e) => e.profile));
  const todayTotal = sumNutrientProfiles(todayEntries.map((e) => e.profile));

  // Weekly semantics (owner's decision): compare the 7-day rolling
  // *average* day against the same per-day ceiling/floor thresholds the
  // evaluator already uses for a single day — not the raw weekly sum
  // against a scaled-up limit (the two are mathematically equivalent for
  // ceilings, but "average day vs. daily limit" is the more natural
  // framing to display facts in).
  const averageDayThisWeek = weekEntries.length > 0 ? scaleNutrientProfile(weekTotal, 1 / 7) : EMPTY_NUTRIENT_PROFILE;

  const totalProfile = period === 'Day' ? todayTotal : averageDayThisWeek;
  const periodLabel = period === 'Day' ? 'today' : 'this week';
  const evaluation = evaluateNutrientProfile(totalProfile, activeConditionIds);
  const baseMicronutrientGrid = buildMicronutrientGrid(totalProfile, activeConditionIds);
  const symptomCorrelation = evaluateSymptomCorrelations(totalProfile, loggedSymptomIds, symptomNameById);
  const micronutrientGrid = mergeSymptomCorrelationsIntoGrid(baseMicronutrientGrid, symptomCorrelation.nutrientCorrelations);
  const templateRecap = buildTrackerRecap(evaluation, baseMicronutrientGrid, conditionNameById, periodLabel);
  const daysTracked = countDaysTracked(weekEntries);
  // Deterministic — same facts the recap itself is built from, never the
  // LLM narration — so the "Revise your plan" link's trigger and query
  // never disagree with what the recap actually says. Gated on actually
  // having logged something for the current period — an entirely empty
  // profile trivially reads as "caution" on every micronutrient (0% of
  // any target), which would otherwise show the link on a day nothing's
  // been logged at all, not because any goal was actually missed.
  const hasLoggedDataForPeriod = period === 'Day' ? todayEntries.length > 0 : weekEntries.length > 0;
  const nutritionConcern = hasLoggedDataForPeriod
    ? findNotableNutritionConcern(evaluation, baseMicronutrientGrid)
    : null;

  const facts = [...buildConditionFacts(evaluation, conditionNameById), ...buildMicronutrientFacts(baseMicronutrientGrid)];
  const explanationRequestKey = JSON.stringify({ kind: 'tracker_recap', periodLabel, facts });

  // Deterministic, not an LLM call (Phase 9, revised 2026-07-21) — live
  // Guardrail testing found the block on this narration kind was
  // structural (~80% of realistic outputs blocked on topical proximity
  // alone, unrelated to actual causal-claim wording), so every Bedrock/
  // Guardrail-billed call was mostly paying for phrasing polish on
  // information the highlighted grid rows already show in full. See
  // engine/symptomCorrelation.ts's own doc comment for the full finding.
  const symptomCorrelationNote = buildSymptomCorrelationNote(symptomCorrelation.nutrientCorrelations);

  // Automatic-on-view, cached-per-input, silent-fallback-on-failure — same
  // Phase 7 decisions as Recipe Detail. The fallback here is the Phase 5
  // template recap (already fact-derived, just not LLM-narrated) rather
  // than nothing, so the summary panel is never left without any recap
  // text at all. Reset to null immediately on a period switch (Day/Week)
  // so a stale narration from the other period never lingers on screen
  // while the new one loads — the template recap for the new period fills
  // in instantly in the meantime.
  useEffect(() => {
    setNarration(null);
    if (facts.length === 0) {
      return;
    }
    let cancelled = false;
    explanationProvider
      .explain({ kind: 'tracker_recap', periodLabel, facts })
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
  }, [explanationRequestKey]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  const recap = narration ?? templateRecap;

  async function handleDelete(id: string) {
    await deleteFoodLogEntry(database, id);
    load();
  }

  async function handleAddPlanned(planned: PlannedMealEntry) {
    const recipe = plannedRecipesById.get(planned.recipeId);
    if (!recipe) {
      return;
    }
    setAddingPlannedMealId(planned.id);
    try {
      await logRecipeEntry(database, {
        recipeId: recipe.id,
        recipeName: recipe.name,
        mealSlot: planned.mealSlot,
        portionScale: 1,
        perServingProfile: recipe.profile,
      });
      await load();
    } finally {
      setAddingPlannedMealId(null);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Tracker</Text>
        <View style={styles.segmentedControl}>
          {(['Day', 'Week'] as Period[]).map((option) => (
            <Pressable
              key={option}
              style={[styles.segment, period === option && styles.segmentActive]}
              onPress={() => setPeriod(option)}
            >
              <Text style={[styles.segmentText, period === option && styles.segmentTextActive]}>{option}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <RedFlagBanner symptomNames={symptomCorrelation.redFlags.map((r) => r.symptomName)} />

      <View style={styles.mealsCard}>
        <View style={styles.mealsHeader}>
          <Text style={styles.mealsHeading}>Today's meals</Text>
          <Pressable style={styles.addButton} onPress={() => navigation.navigate('AddLogEntry')}>
            <Text style={styles.addButtonText}>+ Add entry</Text>
          </Pressable>
        </View>

        {pendingPlannedMeals.map((planned) => {
          const recipe = plannedRecipesById.get(planned.recipeId);
          if (!recipe) {
            return null;
          }
          return (
            <View key={planned.id} style={styles.plannedRow}>
              <View style={styles.mealInfo}>
                <Text style={styles.mealName}>{recipe.name}</Text>
                <Text style={styles.mealMeta}>{planned.mealSlot} · planned</Text>
              </View>
              <Pressable
                style={styles.plannedAddButton}
                onPress={() => handleAddPlanned(planned)}
                disabled={addingPlannedMealId === planned.id}
              >
                <Text style={styles.plannedAddButtonText}>
                  {addingPlannedMealId === planned.id ? 'Adding…' : '+ Add'}
                </Text>
              </Pressable>
            </View>
          );
        })}

        {todayEntries.length === 0 && pendingPlannedMeals.length === 0 ? (
          <Text style={styles.emptyMeals}>Nothing logged yet today.</Text>
        ) : todayEntries.length === 0 ? null : (
          todayEntries.map((entry) => (
            <View key={entry.id} style={styles.mealRow}>
              <View style={styles.mealInfo}>
                <Text style={styles.mealName}>{entry.description}</Text>
                <Text style={styles.mealMeta}>
                  {entry.mealSlot} · {Math.round(entry.profile.calories)} kcal
                </Text>
              </View>
              <Pressable onPress={() => handleDelete(entry.id)}>
                <Text style={styles.removeLink}>Remove</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>

      <TrackerSummaryPanel
        totalProfile={totalProfile}
        evaluation={evaluation}
        micronutrientGrid={micronutrientGrid}
        conditionNameById={conditionNameById}
        consistencyDaysTracked={daysTracked}
        consistencyWindowDays={7}
        recap={recap}
        symptomCorrelationNote={symptomCorrelationNote}
        onRevisePlan={
          nutritionConcern
            ? () => navigation.navigate('MealSuggestionChat', { initialQuery: nutritionConcern.label })
            : undefined
        }
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEFBE8' },
  content: { padding: 16, paddingBottom: 32 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEFBE8' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontSize: 22, fontWeight: '600', color: '#1F2937' },
  segmentedControl: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderWidth: 0.5, borderColor: '#E5E7EB', borderRadius: 999, padding: 3 },
  segment: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  segmentActive: { backgroundColor: '#1B8A5A' },
  segmentText: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  segmentTextActive: { color: '#FFFFFF' },
  mealsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 0.5,
    borderColor: '#E5E7EB',
    padding: 14,
    marginBottom: 16,
  },
  mealsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  mealsHeading: { fontSize: 16, fontWeight: '600', color: '#1F2937' },
  addButton: { paddingHorizontal: 10, paddingVertical: 5 },
  addButtonText: { fontSize: 13, fontWeight: '600', color: '#1B8A5A' },
  emptyMeals: { fontSize: 14, color: '#6B7280' },
  mealRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderWidth: 0.5, borderColor: '#E5E7EB', borderRadius: 12, padding: 12, marginBottom: 8 },
  mealInfo: { flex: 1 },
  mealName: { fontSize: 14, fontWeight: '500', color: '#1F2937' },
  mealMeta: { fontSize: 12, color: '#6B7280', textTransform: 'capitalize', marginTop: 2 },
  removeLink: { fontSize: 12, fontWeight: '600', color: '#DC2626' },
  plannedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#E6F7EF',
    borderWidth: 0.5,
    borderColor: '#BFE6D2',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  plannedAddButton: { backgroundColor: '#1B8A5A', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 12 },
  plannedAddButtonText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
});
