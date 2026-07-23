import { createDatabase } from '../../../data/database';
import { awardBadge } from '../../../data/earnedBadges';
import { setRecipeFavorited } from '../../../data/favoriteRecipes';
import { logManualFoodEntry } from '../../../data/foodLog';
import { setPlannedMeal } from '../../../data/plannedMeals';
import type { NutrientProfile } from '../../../engine/types';
import { computeGamificationSnapshot } from '../gamificationSnapshot';

function profile(overrides: Partial<NutrientProfile> = {}): NutrientProfile {
  return {
    calories: 200,
    sodiumMg: 100,
    potassiumMg: 200,
    phosphorusMg: 100,
    saturatedFatG: 1,
    transFatG: 0,
    addedSugarG: 0,
    fiberG: 2,
    proteinG: 10,
    omega3G: 0.1,
    carbsG: 20,
    fatG: 5,
    ironMg: 1,
    vitaminDMcg: 1,
    calciumMg: 50,
    zincMg: 1,
    biotinMcg: 1,
    vitaminAMcg: 1,
    vitaminCMg: 1,
    vitaminKMcg: 1,
    vitaminB12Mcg: 1,
    vitaminB6Mg: 1,
    folateMcg: 1,
    magnesiumMg: 1,
    riboflavinMg: 1,
    niacinMg: 1,
    containsArtificialDyes: false,
    containsArtificialPreservatives: false,
    containsAlcohol: false,
    ...overrides,
  };
}

describe('computeGamificationSnapshot', () => {
  it('returns an all-zero, no-badges-earned snapshot for a brand-new database', async () => {
    const database = createDatabase();

    const snapshot = await computeGamificationSnapshot(database);

    expect(snapshot.dailyTrackingStreak).toBe(0);
    expect(snapshot.weeklyFullPlanStreak).toBe(0);
    expect(snapshot.xpTotal).toBe(0);
    expect(snapshot.level).toEqual({ level: 1, xpIntoLevel: 0, xpForNextLevel: 100 });
    expect(snapshot.badges.every((b) => !b.earned)).toBe(true);
  });

  it('awards "logged_in" after the first tracked meal', async () => {
    const database = createDatabase();
    await logManualFoodEntry(database, { foodName: 'Banana', mealSlot: 'snack', portionScale: 1, perServingProfile: profile() });

    const snapshot = await computeGamificationSnapshot(database);

    const badge = snapshot.badges.find((b) => b.definition.id === 'logged_in');
    expect(badge?.earned).toBe(true);
    expect(badge?.earnedAt).toBeInstanceOf(Date);
  });

  it('awards "cookbook_started" after the first favorited recipe', async () => {
    const database = createDatabase();
    await setRecipeFavorited(database, 'turkey-chili', true);

    const snapshot = await computeGamificationSnapshot(database);

    expect(snapshot.badges.find((b) => b.definition.id === 'cookbook_started')?.earned).toBe(true);
  });

  it('a badge stays earned even after the live data that would have earned it no longer holds', async () => {
    const database = createDatabase();
    // Simulates an earlier session where a real 7-day streak earned this
    // badge — no food_log entries exist now, so the *live* streak is 0.
    await awardBadge(database, 'seven_day_tracker');

    const snapshot = await computeGamificationSnapshot(database);

    expect(snapshot.dailyTrackingStreak).toBe(0);
    expect(snapshot.badges.find((b) => b.definition.id === 'seven_day_tracker')?.earned).toBe(true);
  });

  it('is idempotent: calling it twice does not duplicate the earned badge or change the XP total', async () => {
    const database = createDatabase();
    await logManualFoodEntry(database, { foodName: 'Banana', mealSlot: 'snack', portionScale: 1, perServingProfile: profile() });

    const first = await computeGamificationSnapshot(database);
    const second = await computeGamificationSnapshot(database);

    expect(second.xpTotal).toBe(first.xpTotal);
    expect(second.badges.filter((b) => b.earned)).toHaveLength(first.badges.filter((b) => b.earned).length);
  });

  it('includes planned-slot and logged-meal counts (plus any newly-earned badge) in the XP total', async () => {
    const database = createDatabase();
    await setPlannedMeal(database, '2026-07-20', 'breakfast', 'turkey-chili');
    await logManualFoodEntry(database, { foodName: 'Banana', mealSlot: 'snack', portionScale: 1, perServingProfile: profile() });

    const snapshot = await computeGamificationSnapshot(database);

    // 1 planned slot (10) + 1 logged meal (10) + newly-earned "logged_in" badge (50) = 70
    expect(snapshot.xpTotal).toBe(70);
  });
});
