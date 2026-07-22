import { Q } from '@nozbe/watermelondb';
import type { Database } from '@nozbe/watermelondb';

import type FoodLogEntry from './models/FoodLogEntry';
import { scaleNutrientProfile } from '../engine/aggregate';
import type { NutrientProfile } from '../engine/types';
import type { MealType } from '../providers/RecipeProvider';

export type FoodLogSource = 'manual' | 'recipe';

export interface FoodLogEntrySummary {
  id: string;
  loggedAt: Date;
  mealSlot: MealType;
  source: FoodLogSource;
  recipeId?: string;
  /** The food/recipe's display name at log time (frozen, like the nutrient
   * snapshot — a later rename in the corpus shouldn't rewrite history). */
  description: string;
  portionScale: number;
  /** Already portion-scaled — the per-serving profile times portionScale,
   * frozen at log time (see nutrient_snapshot_json's schema comment). */
  profile: NutrientProfile;
}

export interface LogManualFoodEntryInput {
  foodName: string;
  mealSlot: MealType;
  portionScale: number;
  perServingProfile: NutrientProfile;
  loggedAt?: Date;
}

export interface LogRecipeEntryInput {
  recipeId: string;
  recipeName: string;
  mealSlot: MealType;
  portionScale: number;
  perServingProfile: NutrientProfile;
  loggedAt?: Date;
}

function toSummary(row: FoodLogEntry): FoodLogEntrySummary {
  return {
    id: row.id,
    loggedAt: row.loggedAt,
    mealSlot: row.mealSlot as MealType,
    source: row.source as FoodLogSource,
    recipeId: row.recipeId ?? undefined,
    description: row.foodDescription ?? '',
    portionScale: row.portionScale,
    profile: JSON.parse(row.nutrientSnapshotJson) as NutrientProfile,
  };
}

/**
 * Manual entry — per the owner's decision, always sourced from the mock
 * `NutrientDataProvider` catalog (see AddLogEntryScreen), so
 * `perServingProfile` always comes from a real lookup, never a guessed/
 * zeroed profile. `source` is fixed to `'manual'`; `recipe_id` stays unset.
 */
export async function logManualFoodEntry(database: Database, input: LogManualFoodEntryInput): Promise<void> {
  const scaledProfile = scaleNutrientProfile(input.perServingProfile, input.portionScale);
  await database.write(async () => {
    await database.get<FoodLogEntry>('food_log').create((row) => {
      row.loggedAt = input.loggedAt ?? new Date();
      row.mealSlot = input.mealSlot;
      row.source = 'manual';
      row.foodDescription = input.foodName;
      row.portionScale = input.portionScale;
      row.nutrientSnapshotJson = JSON.stringify(scaledProfile);
    });
  });
}

/**
 * Recipe-based (portion-scaled) logging. `recipe.profile` is per-serving
 * (see RecipeProvider.ts); `portionScale` is the number of servings
 * actually eaten. The recipe's name is frozen into `food_description` too
 * (not just `recipe_id`) so the entry list can render without a second
 * `RecipeProvider.getRecipe` lookup per row.
 */
export async function logRecipeEntry(database: Database, input: LogRecipeEntryInput): Promise<void> {
  const scaledProfile = scaleNutrientProfile(input.perServingProfile, input.portionScale);
  await database.write(async () => {
    await database.get<FoodLogEntry>('food_log').create((row) => {
      row.loggedAt = input.loggedAt ?? new Date();
      row.mealSlot = input.mealSlot;
      row.source = 'recipe';
      row.recipeId = input.recipeId;
      row.foodDescription = input.recipeName;
      row.portionScale = input.portionScale;
      row.nutrientSnapshotJson = JSON.stringify(scaledProfile);
    });
  });
}

/** Inclusive of both endpoints, sorted most-recent-first. */
export async function getFoodLogEntriesInRange(
  database: Database,
  start: Date,
  end: Date
): Promise<FoodLogEntrySummary[]> {
  const rows = await database
    .get<FoodLogEntry>('food_log')
    .query(Q.where('logged_at', Q.between(start.getTime(), end.getTime())), Q.sortBy('logged_at', Q.desc))
    .fetch();
  return rows.map(toSummary);
}

/** Every entry ever logged, sorted most-recent-first — Phase 10's data
 * export needs the full tracker history, not just a rolling window. */
export async function getAllFoodLogEntries(database: Database): Promise<FoodLogEntrySummary[]> {
  const rows = await database.get<FoodLogEntry>('food_log').query(Q.sortBy('logged_at', Q.desc)).fetch();
  return rows.map(toSummary);
}

export async function deleteFoodLogEntry(database: Database, entryId: string): Promise<void> {
  await database.write(async () => {
    const row = await database.get<FoodLogEntry>('food_log').find(entryId);
    await row.destroyPermanently();
  });
}

export interface DateRange {
  start: Date;
  end: Date;
}

/** Local-device midnight-to-midnight for `now`'s calendar date. */
export function getTodayRange(now: Date = new Date()): DateRange {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  return { start, end };
}

/**
 * Rolling 7-day window ending today (today and the 6 days before it) — per
 * the owner's decision, not a calendar-week (Mon-Sun) reset. Used for both
 * the Tracker's "Week" evaluation and its always-on 7-day consistency stat.
 */
export function getRollingWeekRange(now: Date = new Date()): DateRange {
  const { end } = getTodayRange(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
  return { start, end };
}

/** Local 'YYYY-MM-DD' key for `date` — a small standalone copy of
 * `plannedMeals.ts`'s own `toDateKey`, kept separate rather than
 * cross-imported since the two files' rolling weeks run in opposite
 * directions and are otherwise independent (see `getTrackerWeekDates`'s
 * own doc comment). */
function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fromDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * Date keys for the Tracker's rolling week, most-recent-first (today, then
 * the 6 days before it) — matches this file's existing "most-recent-first"
 * sort convention (`getFoodLogEntriesInRange`/`getAllFoodLogEntries`), and
 * the same window `getRollingWeekRange` already covers, just as date-key
 * strings instead of a start/end `Date` pair. Backs the Tracker's
 * backdated-entry day-strip (owner-requested 2026-07-22): a user can log
 * against any of these 7 days, not just today.
 */
export function getTrackerWeekDates(now: Date = new Date()): string[] {
  return Array.from({ length: 7 }, (_, i) => toDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
}

/** Local midnight-to-midnight range for an arbitrary `dateKey` — the same
 * shape as `getTodayRange`, but for any day in the tracker week, not just
 * today. */
export function getDayRange(dateKey: string): DateRange {
  const date = fromDateKey(dateKey);
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
  return { start, end };
}

/**
 * The `loggedAt` timestamp to write for a backdated entry against
 * `dateKey`. Today keeps its real current time (unchanged behavior,
 * preserves today's existing most-recent-first ordering within the day);
 * a past day gets local noon — unambiguously inside that calendar day
 * regardless of timezone edge cases, without claiming a fake "exact time
 * eaten" the app never actually captured.
 */
export function resolveLoggedAt(dateKey: string, now: Date = new Date()): Date {
  if (dateKey === toDateKey(now)) {
    return now;
  }
  const date = fromDateKey(dateKey);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
}
