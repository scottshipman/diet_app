import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StackActions } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { database } from '../../../data';
import { getPlannedMealsForDates, getPlannerWeekDates, setPlannedMeal } from '../../../data/plannedMeals';
import { SeedRecipeProvider } from '../../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../../providers/mock/allRecipes';
import type { Recipe } from '../../../providers/RecipeProvider';
import type { RootStackScreenProps } from '../../../navigation/types';

type Props = RootStackScreenProps<'AddToPlan'>;

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);
const WEEKDAY_LABEL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function dayLabel(dateKey: string): { weekday: string; day: string } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return { weekday: WEEKDAY_LABEL[date.getDay()], day: String(date.getDate()) };
}

interface SlotOption {
  plannedDate: string;
  isEmpty: boolean;
  currentRecipeName: string | null;
}

interface JustAdded {
  weekday: string;
  day: string;
  mealType: string;
}

/** Owner-reported gap (2026-07-28): tapping a slot closed this screen with
 * zero feedback, so confirming the add actually worked meant navigating to
 * the Planner tab and checking. This is how long the confirmation view
 * (below) stays up before auto-navigating back. Raised from an initial
 * 1100ms to 5000ms the same day — the owner couldn't read it in time — and
 * paired with an explicit "Done" button rather than relying on the reader
 * to discover that tapping the card itself also dismisses it early. */
const CONFIRMATION_HOLD_MS = 5000;

/**
 * "Add to plan" — reachable from any suggestion card (Meal Suggestion
 * Chat), letting a recipe be assigned directly to an upcoming slot of its
 * own meal type, closing the gap where the suggestion chat previously had
 * no way to actually place a recipe into the plan. Lists every day in the
 * visible rolling week for that one meal type (a recipe belongs to exactly
 * one), empty days sorted first per the owner's decision — already-filled
 * days are still offered (tapping overwrites, the same re-plan convention
 * the Planner grid itself already uses), with the currently-planned
 * recipe's name shown so the user knows what they'd replace.
 *
 * Always reached via `navigation.push(...)`, not `.navigate(...)` (see
 * navigation/types.ts) — this screen's own data is only ever fetched once,
 * on mount, so a `push`-guaranteed fresh instance per tap is what keeps a
 * second "Add to plan" tap from ever resurfacing a stale instance for a
 * different recipe/date still mounted earlier in the stack, without
 * needing to re-fetch anything the caller (Meal Suggestion Chat) doesn't
 * itself need to reload.
 */
export default function AddToPlanScreen({ navigation, route }: Props) {
  const { recipeId } = route.params;
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [slots, setSlots] = useState<SlotOption[] | null>(null);
  const [justAdded, setJustAdded] = useState<JustAdded | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      const weekDates = getPlannerWeekDates();
      const [targetRecipe, entries] = await Promise.all([
        recipeProvider.getRecipe(recipeId),
        getPlannedMealsForDates(database, weekDates),
      ]);
      if (cancelled) {
        return;
      }
      if (!targetRecipe) {
        setSlots([]);
        return;
      }

      const entryByDate = new Map(
        entries.filter((e) => e.mealSlot === targetRecipe.mealType).map((e) => [e.plannedDate, e.recipeId])
      );
      const filledRecipeIds = [...new Set(entryByDate.values())];
      const filledRecipes = await Promise.all(filledRecipeIds.map((id) => recipeProvider.getRecipe(id)));
      if (cancelled) {
        return;
      }
      const nameById = new Map(filledRecipes.filter((r): r is Recipe => r !== null).map((r) => [r.id, r.name]));

      const options: SlotOption[] = weekDates.map((plannedDate) => {
        const filledRecipeId = entryByDate.get(plannedDate);
        return {
          plannedDate,
          isEmpty: !filledRecipeId,
          currentRecipeName: filledRecipeId ? (nameById.get(filledRecipeId) ?? null) : null,
        };
      });
      // Empty slots first, filled slots after — both groups keep their
      // original (already date-ordered) relative order.
      const sorted = [...options.filter((o) => o.isEmpty), ...options.filter((o) => !o.isEmpty)];

      setRecipe(targetRecipe);
      setSlots(sorted);
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [recipeId]);

  async function handlePick(plannedDate: string) {
    if (!recipe) {
      return;
    }
    await setPlannedMeal(database, plannedDate, recipe.mealType, recipeId);
    setJustAdded({ ...dayLabel(plannedDate), mealType: recipe.mealType });
  }

  useEffect(() => {
    if (!justAdded) {
      return;
    }
    const timer = setTimeout(() => navigation.goBack(), CONFIRMATION_HOLD_MS);
    return () => clearTimeout(timer);
  }, [justAdded, navigation]);

  // Same reasoning as MealSuggestionChatScreen's own Close handler —
  // `popToTop`, not `navigate('Main')`, so returning to Main doesn't reset
  // whichever tab the user actually came from.
  function handleClose() {
    navigation.dispatch(StackActions.popToTop());
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topRow}>
          <Pressable onPress={handleClose} accessibilityRole="button" style={styles.closeButton}>
            <Text style={styles.closeButtonText}>Close</Text>
          </Pressable>
        </View>

        {justAdded ? (
          <View style={styles.confirmation} accessibilityLiveRegion="polite">
            <View style={styles.confirmationIconCircle}>
              <Ionicons name="checkmark" size={22} color="#FFFFFF" />
            </View>
            <Text style={styles.confirmationTitle}>Added to your plan</Text>
            <Text style={styles.confirmationSubtitle}>
              {recipe?.name} · {justAdded.weekday} {justAdded.day} ·{' '}
              {justAdded.mealType.charAt(0).toUpperCase() + justAdded.mealType.slice(1)}
            </Text>
            <Pressable
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              style={styles.confirmationDoneButton}
            >
              <Text style={styles.confirmationDoneButtonText}>Done</Text>
            </Pressable>
          </View>
        ) : slots === null ? (
          <ActivityIndicator style={styles.spinner} />
        ) : !recipe ? (
          <Text style={styles.emptyState}>Recipe not found.</Text>
        ) : (
          <>
            <Text style={styles.title}>{recipe.name}</Text>
            <Text style={styles.subtitle}>Pick a day for {recipe.mealType}</Text>
            {slots.map((slot) => {
              const { weekday, day } = dayLabel(slot.plannedDate);
              return (
                <Pressable
                  key={slot.plannedDate}
                  style={styles.slotRow}
                  onPress={() => handlePick(slot.plannedDate)}
                  accessibilityRole="button"
                >
                  <Text style={styles.slotDate}>
                    {weekday} {day}
                  </Text>
                  <Text style={slot.isEmpty ? styles.slotEmpty : styles.slotFilled}>
                    {slot.isEmpty ? 'Empty' : `Currently: ${slot.currentRecipeName ?? 'planned'}`}
                  </Text>
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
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
  spinner: { marginTop: 24 },
  emptyState: { fontSize: 15, opacity: 0.7 },
  confirmation: { alignItems: 'center', paddingVertical: 40 },
  confirmationIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#1B8A5A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  confirmationTitle: { fontSize: 17, fontWeight: '700', color: '#1F2937' },
  confirmationSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 4, textAlign: 'center' },
  confirmationDoneButton: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#1B8A5A',
  },
  confirmationDoneButtonText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  title: { fontSize: 18, fontWeight: '600', color: '#1F2937', marginBottom: 2 },
  subtitle: { fontSize: 13, color: '#6B7280', marginBottom: 16, textTransform: 'capitalize' },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 0.5,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  slotDate: { fontSize: 15, fontWeight: '600', color: '#1F2937' },
  slotEmpty: { fontSize: 13, fontWeight: '600', color: '#1B8A5A' },
  slotFilled: { fontSize: 13, color: '#6B7280', flexShrink: 1, textAlign: 'right', marginLeft: 8 },
});
