import { createDatabase } from '../database';
import {
  clearPlannedMeal,
  getFatigueLookbackStartDate,
  getPlannedMealsForDates,
  getPlannedMealsSince,
  getPlannerWeekDates,
  setPlannedMeal,
} from '../plannedMeals';

describe('getPlannerWeekDates', () => {
  it('returns today plus the next 6 days, in order, ending 6 days after today', () => {
    const dates = getPlannerWeekDates(new Date(2026, 6, 21));

    expect(dates).toEqual([
      '2026-07-21',
      '2026-07-22',
      '2026-07-23',
      '2026-07-24',
      '2026-07-25',
      '2026-07-26',
      '2026-07-27',
    ]);
  });

  it('rolls across a month boundary correctly', () => {
    const dates = getPlannerWeekDates(new Date(2026, 6, 30));

    expect(dates).toEqual([
      '2026-07-30',
      '2026-07-31',
      '2026-08-01',
      '2026-08-02',
      '2026-08-03',
      '2026-08-04',
      '2026-08-05',
    ]);
  });
});

describe('planned_meals data layer', () => {
  it('returns an empty array when nothing is planned', async () => {
    const database = createDatabase();
    expect(await getPlannedMealsForDates(database, getPlannerWeekDates())).toEqual([]);
  });

  it('fills a slot and reads it back', async () => {
    const database = createDatabase();

    await setPlannedMeal(database, '2026-07-21', 'breakfast', 'turkey-chili');

    const entries = await getPlannedMealsForDates(database, ['2026-07-21']);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      plannedDate: '2026-07-21',
      mealSlot: 'breakfast',
      recipeId: 'turkey-chili',
    });
  });

  it('re-planning an already-filled slot overwrites it rather than stacking a second row', async () => {
    const database = createDatabase();

    await setPlannedMeal(database, '2026-07-21', 'dinner', 'turkey-chili');
    await setPlannedMeal(database, '2026-07-21', 'dinner', 'grilled-salmon-quinoa-bowl');

    const entries = await getPlannedMealsForDates(database, ['2026-07-21']);
    expect(entries).toHaveLength(1);
    expect(entries[0].recipeId).toBe('grilled-salmon-quinoa-bowl');
  });

  it('only returns entries whose plannedDate is in the requested set', async () => {
    const database = createDatabase();

    await setPlannedMeal(database, '2026-07-21', 'breakfast', 'turkey-chili');
    await setPlannedMeal(database, '2026-08-15', 'breakfast', 'turkey-chili');

    const entries = await getPlannedMealsForDates(database, ['2026-07-21']);
    expect(entries.map((e) => e.plannedDate)).toEqual(['2026-07-21']);
  });

  it('clears a filled slot', async () => {
    const database = createDatabase();

    await setPlannedMeal(database, '2026-07-21', 'lunch', 'turkey-chili');
    await clearPlannedMeal(database, '2026-07-21', 'lunch');

    expect(await getPlannedMealsForDates(database, ['2026-07-21'])).toEqual([]);
  });

  it('keeps different meal slots on the same day independent', async () => {
    const database = createDatabase();

    await setPlannedMeal(database, '2026-07-21', 'breakfast', 'turkey-chili');
    await setPlannedMeal(database, '2026-07-21', 'dinner', 'grilled-salmon-quinoa-bowl');
    await clearPlannedMeal(database, '2026-07-21', 'breakfast');

    const entries = await getPlannedMealsForDates(database, ['2026-07-21']);
    expect(entries).toHaveLength(1);
    expect(entries[0].mealSlot).toBe('dinner');
  });
});

describe('getFatigueLookbackStartDate', () => {
  it('returns 21 days before the given date', () => {
    expect(getFatigueLookbackStartDate(new Date(2026, 6, 22))).toBe('2026-07-01');
  });

  it('rolls across a month boundary correctly', () => {
    expect(getFatigueLookbackStartDate(new Date(2026, 0, 5))).toBe('2025-12-15');
  });
});

describe('getPlannedMealsSince', () => {
  it('returns rows on or after the cutoff date', async () => {
    const database = createDatabase();
    await setPlannedMeal(database, '2026-07-01', 'breakfast', 'turkey-chili');
    await setPlannedMeal(database, '2026-07-15', 'lunch', 'turkey-chili');

    const entries = await getPlannedMealsSince(database, '2026-07-01');

    expect(entries.map((e) => e.plannedDate).sort()).toEqual(['2026-07-01', '2026-07-15']);
  });

  it('excludes rows before the cutoff date', async () => {
    const database = createDatabase();
    await setPlannedMeal(database, '2026-06-30', 'breakfast', 'turkey-chili');
    await setPlannedMeal(database, '2026-07-01', 'lunch', 'turkey-chili');

    const entries = await getPlannedMealsSince(database, '2026-07-01');

    expect(entries.map((e) => e.plannedDate)).toEqual(['2026-07-01']);
  });

  it('includes already-filled slots within the current planner week, not just past history', async () => {
    const database = createDatabase();
    await setPlannedMeal(database, '2026-08-15', 'dinner', 'turkey-chili');

    const entries = await getPlannedMealsSince(database, '2026-07-01');

    expect(entries.map((e) => e.plannedDate)).toEqual(['2026-08-15']);
  });
});
