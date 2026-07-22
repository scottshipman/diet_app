import { createDatabase } from '../database';
import {
  deleteFoodLogEntry,
  getAllFoodLogEntries,
  getDayRange,
  getFoodLogEntriesInRange,
  getRollingWeekRange,
  getTodayRange,
  getTrackerWeekDates,
  logManualFoodEntry,
  logRecipeEntry,
  resolveLoggedAt,
} from '../foodLog';
import type { NutrientProfile } from '../../engine/types';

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

describe('foodLog', () => {
  it('logs a manual entry, portion-scaled, and reads it back in range', async () => {
    const database = createDatabase();
    const loggedAt = new Date('2026-07-20T08:00:00Z');

    await logManualFoodEntry(database, {
      foodName: 'Banana, 1 medium',
      mealSlot: 'breakfast',
      portionScale: 2,
      perServingProfile: profile({ calories: 105, potassiumMg: 422 }),
      loggedAt,
    });

    const entries = await getFoodLogEntriesInRange(
      database,
      new Date('2026-07-20T00:00:00Z'),
      new Date('2026-07-20T23:59:59Z')
    );

    expect(entries).toHaveLength(1);
    expect(entries[0].source).toBe('manual');
    expect(entries[0].description).toBe('Banana, 1 medium');
    expect(entries[0].mealSlot).toBe('breakfast');
    expect(entries[0].portionScale).toBe(2);
    // Portion-scaled: 2x a 105-calorie, 422mg-potassium serving.
    expect(entries[0].profile.calories).toBe(210);
    expect(entries[0].profile.potassiumMg).toBe(844);
  });

  it('logs a recipe-based entry with the recipe id preserved', async () => {
    const database = createDatabase();

    await logRecipeEntry(database, {
      recipeId: 'grilled-salmon-quinoa-bowl',
      recipeName: 'Grilled Salmon & Quinoa Bowl',
      mealSlot: 'dinner',
      portionScale: 1.5,
      perServingProfile: profile({ calories: 420, sodiumMg: 180 }),
    });

    const entries = await getFoodLogEntriesInRange(
      database,
      new Date(Date.now() - 24 * 60 * 60 * 1000),
      new Date(Date.now() + 24 * 60 * 60 * 1000)
    );

    expect(entries).toHaveLength(1);
    expect(entries[0].source).toBe('recipe');
    expect(entries[0].recipeId).toBe('grilled-salmon-quinoa-bowl');
    expect(entries[0].profile.calories).toBe(630); // 420 * 1.5
    expect(entries[0].profile.sodiumMg).toBe(270); // 180 * 1.5
  });

  it('only returns entries within the requested range', async () => {
    const database = createDatabase();

    await logManualFoodEntry(database, {
      foodName: 'In range',
      mealSlot: 'lunch',
      portionScale: 1,
      perServingProfile: profile(),
      loggedAt: new Date('2026-07-20T12:00:00Z'),
    });
    await logManualFoodEntry(database, {
      foodName: 'Out of range',
      mealSlot: 'lunch',
      portionScale: 1,
      perServingProfile: profile(),
      loggedAt: new Date('2026-07-01T12:00:00Z'),
    });

    const entries = await getFoodLogEntriesInRange(
      database,
      new Date('2026-07-20T00:00:00Z'),
      new Date('2026-07-20T23:59:59Z')
    );

    expect(entries).toHaveLength(1);
    expect(entries[0].description).toBe('In range');
  });

  it('getAllFoodLogEntries returns every entry regardless of date, most-recent-first (Phase 10 export)', async () => {
    const database = createDatabase();

    await logManualFoodEntry(database, {
      foodName: 'Old entry',
      mealSlot: 'lunch',
      portionScale: 1,
      perServingProfile: profile(),
      loggedAt: new Date('2020-01-01T12:00:00Z'),
    });
    await logManualFoodEntry(database, {
      foodName: 'Recent entry',
      mealSlot: 'dinner',
      portionScale: 1,
      perServingProfile: profile(),
      loggedAt: new Date('2026-07-20T12:00:00Z'),
    });

    const entries = await getAllFoodLogEntries(database);

    expect(entries).toHaveLength(2);
    expect(entries[0].description).toBe('Recent entry');
    expect(entries[1].description).toBe('Old entry');
  });

  it('deletes an entry by id', async () => {
    const database = createDatabase();

    await logManualFoodEntry(database, {
      foodName: 'Removable',
      mealSlot: 'snack',
      portionScale: 1,
      perServingProfile: profile(),
      loggedAt: new Date('2026-07-20T12:00:00Z'),
    });

    const [entry] = await getFoodLogEntriesInRange(
      database,
      new Date('2026-07-20T00:00:00Z'),
      new Date('2026-07-20T23:59:59Z')
    );

    await deleteFoodLogEntry(database, entry.id);

    const remaining = await getFoodLogEntriesInRange(
      database,
      new Date('2026-07-20T00:00:00Z'),
      new Date('2026-07-20T23:59:59Z')
    );
    expect(remaining).toHaveLength(0);
  });

  it('sorts entries most-recent-first', async () => {
    const database = createDatabase();

    await logManualFoodEntry(database, {
      foodName: 'Earlier',
      mealSlot: 'breakfast',
      portionScale: 1,
      perServingProfile: profile(),
      loggedAt: new Date('2026-07-20T08:00:00Z'),
    });
    await logManualFoodEntry(database, {
      foodName: 'Later',
      mealSlot: 'dinner',
      portionScale: 1,
      perServingProfile: profile(),
      loggedAt: new Date('2026-07-20T19:00:00Z'),
    });

    const entries = await getFoodLogEntriesInRange(
      database,
      new Date('2026-07-20T00:00:00Z'),
      new Date('2026-07-20T23:59:59Z')
    );

    expect(entries.map((e) => e.description)).toEqual(['Later', 'Earlier']);
  });
});

describe('getTodayRange', () => {
  it('spans local midnight to 23:59:59.999 for the given date', () => {
    const { start, end } = getTodayRange(new Date(2026, 6, 20, 14, 30));
    expect(start).toEqual(new Date(2026, 6, 20, 0, 0, 0, 0));
    expect(end).toEqual(new Date(2026, 6, 20, 23, 59, 59, 999));
  });
});

describe('getRollingWeekRange', () => {
  it('spans the 6 days before today through the end of today (rolling, not calendar-week)', () => {
    const { start, end } = getRollingWeekRange(new Date(2026, 6, 20, 14, 30));
    expect(start).toEqual(new Date(2026, 6, 14, 0, 0, 0, 0));
    expect(end).toEqual(new Date(2026, 6, 20, 23, 59, 59, 999));
  });
});

describe('getTrackerWeekDates', () => {
  it('returns 7 date keys, most-recent-first, today through 6 days ago', () => {
    const dates = getTrackerWeekDates(new Date(2026, 6, 20, 14, 30));
    expect(dates).toEqual(['2026-07-20', '2026-07-19', '2026-07-18', '2026-07-17', '2026-07-16', '2026-07-15', '2026-07-14']);
  });
});

describe('getDayRange', () => {
  it('spans local midnight to 23:59:59.999 for the given date key', () => {
    const { start, end } = getDayRange('2026-07-19');
    expect(start).toEqual(new Date(2026, 6, 19, 0, 0, 0, 0));
    expect(end).toEqual(new Date(2026, 6, 19, 23, 59, 59, 999));
  });
});

describe('resolveLoggedAt', () => {
  it("returns the real current time for today's date key, unchanged from pre-backdating behavior", () => {
    const now = new Date(2026, 6, 20, 14, 30, 5);
    expect(resolveLoggedAt('2026-07-20', now)).toEqual(now);
  });

  it('returns local noon for a past date key', () => {
    const now = new Date(2026, 6, 20, 14, 30, 5);
    expect(resolveLoggedAt('2026-07-17', now)).toEqual(new Date(2026, 6, 17, 12, 0, 0, 0));
  });
});
