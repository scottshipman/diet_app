import { createDatabase } from '../database';
import { getFoodPreferences, saveFoodPreferences } from '../foodPreferences';
import type FoodPreferences from '../models/FoodPreferences';

describe('foodPreferences', () => {
  it('returns null when nothing has been saved (the step is skippable)', async () => {
    const database = createDatabase();
    expect(await getFoodPreferences(database)).toBeNull();
  });

  it('saves preferences and reads them back', async () => {
    const database = createDatabase();

    await saveFoodPreferences(database, {
      dietaryPattern: 'vegetarian',
      allergies: ['peanuts', 'shellfish'],
      dislikedIngredients: ['cilantro', 'olives'],
      cookingTimePreference: '30_to_60',
      equipment: ['oven', 'stovetop'],
    });

    expect(await getFoodPreferences(database)).toEqual({
      dietaryPattern: 'vegetarian',
      allergies: ['peanuts', 'shellfish'],
      dislikedIngredients: ['cilantro', 'olives'],
      cookingTimePreference: '30_to_60',
      equipment: ['oven', 'stovetop'],
    });
  });

  it('saves an entirely empty/skipped preference set as null fields and empty arrays', async () => {
    const database = createDatabase();

    await saveFoodPreferences(database, {
      dietaryPattern: null,
      allergies: [],
      dislikedIngredients: [],
      cookingTimePreference: null,
      equipment: [],
    });

    expect(await getFoodPreferences(database)).toEqual({
      dietaryPattern: null,
      allergies: [],
      dislikedIngredients: [],
      cookingTimePreference: null,
      equipment: [],
    });
  });

  it('updates the existing row in place on a second save, rather than creating a second row', async () => {
    const database = createDatabase();

    await saveFoodPreferences(database, {
      dietaryPattern: 'omnivore',
      allergies: [],
      dislikedIngredients: [],
      cookingTimePreference: null,
      equipment: [],
    });
    await saveFoodPreferences(database, {
      dietaryPattern: 'vegan',
      allergies: ['milk', 'egg'],
      dislikedIngredients: ['mushrooms'],
      cookingTimePreference: 'under_15',
      equipment: ['microwave'],
    });

    const rows = await database.get<FoodPreferences>('food_preferences').query().fetch();
    expect(rows).toHaveLength(1);

    expect(await getFoodPreferences(database)).toEqual({
      dietaryPattern: 'vegan',
      allergies: ['milk', 'egg'],
      dislikedIngredients: ['mushrooms'],
      cookingTimePreference: 'under_15',
      equipment: ['microwave'],
    });
  });
});
