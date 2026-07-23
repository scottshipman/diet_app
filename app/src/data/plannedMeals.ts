import { Q } from '@nozbe/watermelondb';
import type { Database } from '@nozbe/watermelondb';

import type PlannedMeal from './models/PlannedMeal';
import type { MealType } from '../providers/RecipeProvider';

export interface PlannedMealEntry {
  id: string;
  plannedDate: string;
  mealSlot: MealType;
  recipeId: string;
}

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * The Planner's rolling week: today plus the next 6 days, in order —
 * deliberately the opposite direction from Tracker's rolling week (which
 * ends today), since planning is inherently about what hasn't happened
 * yet and reviewing is about what already has.
 */
export function getPlannerWeekDates(now: Date = new Date()): string[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    return toDateKey(d);
  });
}

function toEntry(row: PlannedMeal): PlannedMealEntry {
  return {
    id: row.id,
    plannedDate: row.plannedDate,
    mealSlot: row.mealSlot as MealType,
    recipeId: row.recipeId,
  };
}

/** Every filled slot whose `plannedDate` is one of `dateKeys` (e.g. `getPlannerWeekDates()`'s output). */
export async function getPlannedMealsForDates(database: Database, dateKeys: string[]): Promise<PlannedMealEntry[]> {
  if (dateKeys.length === 0) {
    return [];
  }
  const rows = await database
    .get<PlannedMeal>('planned_meals')
    .query(Q.where('planned_date', Q.oneOf(dateKeys)))
    .fetch();
  return rows.map(toEntry);
}

/** Every planned_meals row ever written, regardless of date — Phase 14's
 * gamification snapshot needs full history to count fully-planned weeks
 * and detect the "First Week Planned"/"Full Plate" badges, not just the
 * currently-visible rolling week. Mirrors `foodLog.ts`'s `getAllFoodLogEntries`. */
export async function getAllPlannedMeals(database: Database): Promise<PlannedMealEntry[]> {
  const rows = await database.get<PlannedMeal>('planned_meals').query().fetch();
  return rows.map(toEntry);
}

/**
 * The lookback-window start for rapid-fire mode's fatigue-adjusted
 * weighting (Phase 12) — 21 days back from today (3x the planner's own
 * rolling-week length), a "don't repeat too soon" horizon.
 */
export function getFatigueLookbackStartDate(now: Date = new Date()): string {
  return toDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 21));
}

/**
 * Every planned_meals row with `plannedDate >= sinceDateKey` — string
 * comparison is safe for zero-padded 'YYYY-MM-DD' keys. Used by rapid-fire
 * mode's fatigue weighting (`engine/rapidFireRanking.ts`'s
 * `computeFatigueAdjustedWeights`) to see real recent usage; deliberately
 * includes both past history and already-filled slots in the current
 * week, since both represent real recent/near-term repetition regardless
 * of which planning path chose them (sheet, search, Cookbook, or
 * rapid-fire itself).
 */
export async function getPlannedMealsSince(database: Database, sinceDateKey: string): Promise<PlannedMealEntry[]> {
  const rows = await database
    .get<PlannedMeal>('planned_meals')
    .query(Q.where('planned_date', Q.gte(sinceDateKey)))
    .fetch();
  return rows.map(toEntry);
}

/**
 * Fills (or re-fills) a single `(plannedDate, mealSlot)` grid cell —
 * upsert semantics, since a plan is current-state, not a log: re-planning
 * an already-filled slot overwrites it rather than stacking a second row.
 */
export async function setPlannedMeal(
  database: Database,
  plannedDate: string,
  mealSlot: MealType,
  recipeId: string
): Promise<void> {
  await database.write(async () => {
    const existing = await database
      .get<PlannedMeal>('planned_meals')
      .query(Q.where('planned_date', plannedDate), Q.where('meal_slot', mealSlot))
      .fetch();

    if (existing.length > 0) {
      await existing[0].update((row) => {
        row.recipeId = recipeId;
      });
      return;
    }

    await database.get<PlannedMeal>('planned_meals').create((row) => {
      row.plannedDate = plannedDate;
      row.mealSlot = mealSlot;
      row.recipeId = recipeId;
    });
  });
}

/** Empties a single grid cell, e.g. the grid's own "Remove" action. */
export async function clearPlannedMeal(database: Database, plannedDate: string, mealSlot: MealType): Promise<void> {
  await database.write(async () => {
    const existing = await database
      .get<PlannedMeal>('planned_meals')
      .query(Q.where('planned_date', plannedDate), Q.where('meal_slot', mealSlot))
      .fetch();
    for (const row of existing) {
      await row.destroyPermanently();
    }
  });
}
