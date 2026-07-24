import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { database } from '../../../data';
import { getActiveConditionIds } from '../../../data/activeConditions';
import { getFoodLogEntriesInRange, getTodayRange } from '../../../data/foodLog';
import { clearPlannedMeal, getPlannedMealsForDates, getPlannerWeekDates } from '../../../data/plannedMeals';
import type { PlannedMealEntry } from '../../../data/plannedMeals';
import { sumNutrientProfiles } from '../../../engine/aggregate';
import { evaluateNutrientProfile } from '../../../engine/evaluator';
import { buildMicronutrientGrid } from '../../../engine/micronutrients';
import { STATUS_COLOR, STATUS_LABEL } from '../../../engine/statusPresentation';
import type { ConditionId, FitStatus } from '../../../engine/types';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { MealType, Recipe } from '../../../providers/RecipeProvider';
import type { MainTabScreenProps } from '../../../navigation/types';
import { conditions as conditionCatalog } from '../../../content';
import PlannerDayForecast from '../components/PlannerDayForecast';

type Props = MainTabScreenProps<'Planner'>;

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);
const MEAL_SLOTS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const WEEKDAY_LABEL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const conditionNameById = new Map(conditionCatalog.map((c) => [c.id, c.name]));

function slotKey(dateKey: string, mealSlot: MealType): string {
  return `${dateKey}:${mealSlot}`;
}

function dayLabel(dateKey: string): { weekday: string; day: string } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return { weekday: WEEKDAY_LABEL[date.getDay()], day: String(date.getDate()) };
}

/**
 * The design guide's §1.2 7×4 weekly planner grid (Phase 11), replacing
 * the Phase 1 placeholder. All 28 (date, slot) cells exist and are
 * addressable, but rather than a literal cramped 2D table on a phone-width
 * screen, this presents as a horizontal day-strip (the "7") over a
 * vertical list of that day's 4 meal slots — an engineering-judgment
 * layout call the design guide doesn't dictate at this level of detail.
 * The rolling week runs forward from today (see `getPlannerWeekDates`),
 * the opposite direction from Tracker's backward-looking week, since
 * planning is about what hasn't happened yet.
 *
 * Owner-requested 2026-07-22: a background image, same `ImageBackground` +
 * full-bleed scrim technique as `CookbookScreen`/`WelcomeScreen` (source
 * cropped to its left, busiest portion — `assets/planner-background.jpg`
 * — since the original photo is landscape with a lot of plain negative
 * space on its right that `resizeMode="cover"`'s own center-crop would
 * otherwise have favored over the food styling). No footer to condense
 * here unlike Cookbook's Browse/Ask buttons — the day-strip/week-actions/
 * empty-banner block already sat outside the slot-list `ScrollView`
 * before this change, so the existing "fixed header, scrolling middle"
 * shape just gets the image behind it. Each slot's meal-name caption (the
 * one bare-text element without its own opaque card) gets a small
 * translucent backing for guaranteed contrast; every bordered/filled
 * element (day chips, week-action buttons, empty banner, filled/empty
 * slot cards) already had a solid background before this change.
 *
 * No in-body "Planner" title (owner-requested 2026-07-22 follow-up,
 * applied to all 5 tab screens) — the native stack header above already
 * shows the tab's title, so a second one directly below it was pure
 * redundancy costing vertical space.
 */
export default function PlannerScreen({ navigation }: Props) {
  const [weekDates] = useState(() => getPlannerWeekDates());
  const [selectedDate, setSelectedDate] = useState(weekDates[0]);
  const [entriesByKey, setEntriesByKey] = useState<Map<string, PlannedMealEntry>>(new Map());
  const [recipesById, setRecipesById] = useState<Map<string, Recipe>>(new Map());
  const [activeConditionIds, setActiveConditionIds] = useState<ConditionId[]>([]);
  const [trackedRecipeIdsToday, setTrackedRecipeIdsToday] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { start, end } = getTodayRange();
    const [entries, conditionIds, todayLogEntries] = await Promise.all([
      getPlannedMealsForDates(database, weekDates),
      getActiveConditionIds(database),
      getFoodLogEntriesInRange(database, start, end),
    ]);
    setActiveConditionIds(conditionIds);
    setTrackedRecipeIdsToday(
      new Set(todayLogEntries.map((e) => e.recipeId).filter((id): id is string => !!id))
    );
    setEntriesByKey(new Map(entries.map((entry) => [slotKey(entry.plannedDate, entry.mealSlot), entry])));

    const uniqueRecipeIds = [...new Set(entries.map((entry) => entry.recipeId))];
    const recipes = await Promise.all(uniqueRecipeIds.map((id) => recipeProvider.getRecipe(id)));
    setRecipesById(new Map(recipes.filter((recipe): recipe is Recipe => recipe !== null).map((r) => [r.id, r])));
    setLoading(false);
  }, [weekDates]);

  // Refetch on focus, same convention as TrackerScreen — right after the
  // suggestion sheet (or RecipeList in pick mode) navigates back having
  // just filled a slot.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  function statusFor(recipe: Recipe): FitStatus | null {
    if (activeConditionIds.length === 0) {
      return null;
    }
    const evaluation = evaluateNutrientProfile(recipe.profile, activeConditionIds);
    return evaluation.hasCaution ? 'caution' : 'fits';
  }

  async function handleClear(mealSlot: MealType) {
    await clearPlannedMeal(database, selectedDate, mealSlot);
    load();
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  // Deterministic day forecast (owner request, 2026-07-24) — same
  // sum/evaluate/grid pipeline Tracker and the notification scheduler
  // already use, applied to the selected day's *planned* slots instead of
  // logged food. No network/LLM call; hidden entirely on an empty day
  // rather than showing an all-zero panel.
  const selectedDayProfiles = MEAL_SLOTS.map((slot) => {
    const entry = entriesByKey.get(slotKey(selectedDate, slot));
    return entry ? recipesById.get(entry.recipeId) : undefined;
  })
    .filter((recipe): recipe is Recipe => !!recipe)
    .map((recipe) => recipe.profile);
  const dayTotalProfile = selectedDayProfiles.length > 0 ? sumNutrientProfiles(selectedDayProfiles) : null;
  const dayEvaluation = dayTotalProfile ? evaluateNutrientProfile(dayTotalProfile, activeConditionIds) : null;
  const dayMicronutrientGrid = dayTotalProfile ? buildMicronutrientGrid(dayTotalProfile, activeConditionIds) : null;

  return (
    <ImageBackground
      source={require('../../../../assets/planner-background.jpg')}
      style={styles.background}
      resizeMode="cover"
    >
      <View style={styles.scrim} />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.dayStrip}
        contentContainerStyle={styles.dayStripContent}
      >
        {weekDates.map((dateKey) => {
          const { weekday, day } = dayLabel(dateKey);
          const isSelected = dateKey === selectedDate;
          return (
            <Pressable
              key={dateKey}
              style={[styles.dayChip, isSelected && styles.dayChipActive]}
              onPress={() => setSelectedDate(dateKey)}
              accessibilityRole="button"
              accessibilityLabel={`${weekday} ${day}`}
            >
              <Text style={[styles.dayWeekday, isSelected && styles.dayTextActive]}>{weekday}</Text>
              <Text style={[styles.dayNumber, isSelected && styles.dayTextActive]}>{day}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.weekActionsRow}>
        <Pressable
          style={styles.weekActionButton}
          onPress={() => navigation.navigate('PlanMyWeek')}
          accessibilityRole="button"
        >
          <Text style={styles.weekActionButtonText}>Plan my week</Text>
        </Pressable>
        {entriesByKey.size > 0 && (
          <Pressable
            style={[styles.weekActionButton, styles.weekActionButtonSecondary]}
            onPress={() => navigation.navigate('ShoppingList')}
            accessibilityRole="button"
          >
            <Text style={[styles.weekActionButtonText, styles.weekActionButtonTextSecondary]}>Shopping list</Text>
          </Pressable>
        )}
      </View>

      {entriesByKey.size === 0 && (
        <View style={styles.emptyBanner}>
          <Text style={styles.emptyBannerText}>Ready to plan the week ahead? Tap a slot below to get started.</Text>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.slotList}>
        {MEAL_SLOTS.map((slot) => {
          const entry = entriesByKey.get(slotKey(selectedDate, slot));
          const recipe = entry ? recipesById.get(entry.recipeId) : undefined;
          const status = recipe ? statusFor(recipe) : null;
          // Only today's slots can ever be tracked — logging is always
          // "I ate this now," there's no logging against a future date.
          const isTracked = selectedDate === weekDates[0] && !!recipe && trackedRecipeIdsToday.has(recipe.id);

          return (
            <View key={slot} style={styles.slotRow}>
              <View style={styles.slotLabelCard}>
                <Text style={styles.slotLabel}>{slot}</Text>
              </View>
              {recipe ? (
                <View style={styles.filledCard}>
                  <Pressable
                    style={styles.filledCardBody}
                    onPress={() => navigation.navigate('RecipeDetail', { recipeId: recipe.id })}
                  >
                    <Text style={styles.filledCardTitle}>{recipe.name}</Text>
                    {status && (
                      <View style={[styles.statusPill, { backgroundColor: `${STATUS_COLOR[status]}1A` }]}>
                        <Text style={[styles.filledCardStatus, { color: STATUS_COLOR[status] }]}>
                          {STATUS_LABEL[status]}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                  {isTracked ? (
                    <View style={styles.trackedBadge}>
                      <Text style={styles.trackedBadgeText}>✓ Tracked</Text>
                    </View>
                  ) : (
                    <Pressable onPress={() => handleClear(slot)}>
                      <Text style={styles.removeLink}>Remove</Text>
                    </Pressable>
                  )}
                </View>
              ) : (
                <Pressable
                  style={styles.emptySlot}
                  onPress={() => navigation.navigate('PlannerSuggestionSheet', { plannedDate: selectedDate, mealSlot: slot })}
                >
                  <Text style={styles.emptySlotText}>+ Add {slot}</Text>
                </Pressable>
              )}
            </View>
          );
        })}

        {dayTotalProfile && dayEvaluation && dayMicronutrientGrid && (
          <PlannerDayForecast
            totalProfile={dayTotalProfile}
            evaluation={dayEvaluation}
            micronutrientGrid={dayMicronutrientGrid}
            conditionNameById={conditionNameById}
          />
        )}
      </ScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(255, 251, 232, 0.6)' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEFBE8' },
  dayStrip: { flexGrow: 0, marginTop: 16, marginBottom: 8 },
  dayStripContent: { paddingHorizontal: 16, gap: 8 },
  dayChip: { alignItems: 'center', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 0.5, borderColor: '#E5E7EB' },
  dayChipActive: { backgroundColor: '#1B8A5A', borderColor: '#1B8A5A' },
  dayWeekday: { fontSize: 11, fontWeight: '600', color: '#6B7280', textTransform: 'uppercase' },
  dayNumber: { fontSize: 16, fontWeight: '600', color: '#1F2937', marginTop: 2 },
  dayTextActive: { color: '#FFFFFF' },
  emptyBanner: { backgroundColor: '#E6F7EF', borderRadius: 12, padding: 12, marginHorizontal: 16, marginBottom: 8 },
  emptyBannerText: { fontSize: 13, color: '#1B8A5A' },
  weekActionsRow: { flexDirection: 'row', gap: 10, marginHorizontal: 16, marginBottom: 8 },
  weekActionButton: { flex: 1, backgroundColor: '#2FA84F', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  weekActionButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  weekActionButtonSecondary: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#1B8A5A' },
  weekActionButtonTextSecondary: { color: '#1B8A5A' },
  slotList: { padding: 16, paddingTop: 8 },
  slotRow: { marginBottom: 14 },
  slotLabelCard: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 251, 232, 0.92)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 6,
  },
  slotLabel: { fontSize: 13, fontWeight: '600', color: '#6B7280', textTransform: 'capitalize' },
  filledCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 0.5, borderColor: '#E5E7EB', padding: 12 },
  filledCardBody: { flex: 1 },
  filledCardTitle: { fontSize: 15, fontWeight: '500', color: '#1F2937', marginBottom: 4 },
  statusPill: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  filledCardStatus: { fontSize: 12, fontWeight: '600' },
  removeLink: { fontSize: 12, fontWeight: '600', color: '#DC2626', marginLeft: 8 },
  trackedBadge: { backgroundColor: '#E6F7EF', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, marginLeft: 8 },
  trackedBadgeText: { fontSize: 12, fontWeight: '600', color: '#1B8A5A' },
  emptySlot: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 2,
    borderColor: '#1B8A5A',
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  emptySlotText: { fontSize: 14, fontWeight: '700', color: '#1F2937' },
});
