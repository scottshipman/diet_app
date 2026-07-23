import type { Database } from '@nozbe/watermelondb';

import { getActiveConditionIds } from '../../data/activeConditions';
import { getEarnedBadges, awardBadge } from '../../data/earnedBadges';
import { getFavoriteRecipeIds } from '../../data/favoriteRecipes';
import { getAllFoodLogEntries } from '../../data/foodLog';
import { getAllPlannedMeals } from '../../data/plannedMeals';
import type { PlannedMealEntry } from '../../data/plannedMeals';
import { evaluateNutrientProfile } from '../../engine/evaluator';
import {
  BADGE_DEFINITIONS,
  computeDailyTrackingStreak,
  computeFullyPlannedWeekKeys,
  computeLevel,
  computeWeeklyFullPlanStreak,
  computeXpTotal,
  evaluateBadgeEligibility,
  groupPlannedEntriesByWeek,
} from '../../engine/gamification';
import type { BadgeDefinition, BadgeId, LevelInfo } from '../../engine/gamification';
import type { ConditionId } from '../../engine/types';
import { SeedRecipeProvider } from '../../providers/mock/SeedRecipeProvider';
import { ALL_RECIPES } from '../../providers/mock/allRecipes';

const recipeProvider = new SeedRecipeProvider(ALL_RECIPES);

export interface GamificationBadgeStatus {
  definition: BadgeDefinition;
  earned: boolean;
  earnedAt?: Date;
}

export interface GamificationSnapshot {
  dailyTrackingStreak: number;
  weeklyFullPlanStreak: number;
  xpTotal: number;
  level: LevelInfo;
  badges: GamificationBadgeStatus[];
  /** Badges that became newly-eligible (and were just persisted) on *this*
   * call — empty on every call except the one where a badge actually
   * crosses its threshold. The UI celebration hook: a badge already in
   * `earned_badges` before this call never reappears here, so there's no
   * extra de-dup needed to avoid re-celebrating the same badge on a later
   * screen focus. */
  justEarnedBadges: BadgeDefinition[];
}

/**
 * The Multi-Condition Master badge is the one badge needing more than
 * local-table counts: it looks up each fully-planned week's recipes and
 * runs the Phase 3 evaluator against them. Short-circuits on the active-
 * condition-count and fully-planned checks first (cheap), and returns as
 * soon as one qualifying week is found (a one-time badge, no need to keep
 * checking once earned).
 */
async function checkMultiConditionMaster(
  plannedMeals: PlannedMealEntry[],
  fullyPlannedWeekKeys: Set<string>,
  activeConditionIds: ConditionId[]
): Promise<boolean> {
  if (activeConditionIds.length < 3 || fullyPlannedWeekKeys.size === 0) {
    return false;
  }

  const entriesByWeek = groupPlannedEntriesByWeek(plannedMeals);
  for (const weekKey of fullyPlannedWeekKeys) {
    const entries = entriesByWeek.get(weekKey) ?? [];
    const uniqueRecipeIds = [...new Set(entries.map((e) => e.recipeId))];
    const recipes = await Promise.all(uniqueRecipeIds.map((id) => recipeProvider.getRecipe(id)));
    const anyConflict = recipes.some(
      (recipe) => recipe && evaluateNutrientProfile(recipe.profile, activeConditionIds).hasConflict
    );
    if (!anyConflict) {
      return true;
    }
  }
  return false;
}

/**
 * Fetches every table Phase 14's system depends on, derives streaks/XP/
 * level/badge-eligibility via `engine/gamification.ts`, persists any
 * newly-earned badges, and returns the full snapshot both `ProgressScreen`
 * and `TrackerScreen`'s summary-panel tie-in call on focus. Streaks/XP/
 * level are always recomputed live here (never stored) — only badges are
 * persisted, since they must stay earned even after the streak/count that
 * earned them later drops.
 */
export async function computeGamificationSnapshot(database: Database): Promise<GamificationSnapshot> {
  const [foodLogEntries, plannedMeals, favoriteIds, earnedBadgeEntries, activeConditionIds] = await Promise.all([
    getAllFoodLogEntries(database),
    getAllPlannedMeals(database),
    getFavoriteRecipeIds(database),
    getEarnedBadges(database),
    getActiveConditionIds(database),
  ]);

  const dailyTrackingStreak = computeDailyTrackingStreak(foodLogEntries.map((e) => e.loggedAt));
  const fullyPlannedWeekKeys = computeFullyPlannedWeekKeys(plannedMeals);
  const weeklyFullPlanStreak = computeWeeklyFullPlanStreak(fullyPlannedWeekKeys);

  const alreadyEarnedKeys = new Set(earnedBadgeEntries.map((b) => b.badgeKey)) as Set<BadgeId>;

  const multiConditionMasterAchieved =
    alreadyEarnedKeys.has('multi_condition_master') ||
    (await checkMultiConditionMaster(plannedMeals, fullyPlannedWeekKeys, activeConditionIds));

  const newlyEligible = evaluateBadgeEligibility(
    {
      fullyPlannedWeekCount: fullyPlannedWeekKeys.size,
      hasLoggedAnyMeal: foodLogEntries.length > 0,
      dailyTrackingStreak,
      hasFavoritedAnyRecipe: favoriteIds.size > 0,
      favoritedRecipeCount: favoriteIds.size,
      multiConditionMasterAchieved,
    },
    alreadyEarnedKeys
  );

  for (const badgeId of newlyEligible) {
    await awardBadge(database, badgeId);
  }

  const earnedKeysAfterAward = new Set<BadgeId>([...alreadyEarnedKeys, ...newlyEligible]);
  const earnedAtByKey = new Map(earnedBadgeEntries.map((b) => [b.badgeKey, b.earnedAt]));
  const awardedJustNow = new Date();

  const xpTotal = computeXpTotal({
    plannedSlotCount: plannedMeals.length,
    loggedMealCount: foodLogEntries.length,
    fullyPlannedWeekCount: fullyPlannedWeekKeys.size,
    dailyTrackingStreak,
    weeklyFullPlanStreak,
    earnedBadgeCount: earnedKeysAfterAward.size,
  });

  const badges: GamificationBadgeStatus[] = BADGE_DEFINITIONS.map((definition) => ({
    definition,
    earned: earnedKeysAfterAward.has(definition.id),
    earnedAt: earnedAtByKey.get(definition.id) ?? (newlyEligible.includes(definition.id) ? awardedJustNow : undefined),
  }));

  const justEarnedBadges = BADGE_DEFINITIONS.filter((definition) => newlyEligible.includes(definition.id));

  return {
    dailyTrackingStreak,
    weeklyFullPlanStreak,
    xpTotal,
    level: computeLevel(xpTotal),
    badges,
    justEarnedBadges,
  };
}
