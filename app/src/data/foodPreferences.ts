import type { Database } from '@nozbe/watermelondb';

import type FoodPreferences from './models/FoodPreferences';
import type { AllergenId, CookingTimePreference, DietaryPattern, EquipmentId } from '../content/foodPreferenceOptions';

export interface FoodPreferencesData {
  dietaryPattern: DietaryPattern | null;
  allergies: AllergenId[];
  dislikedIngredients: string[];
  cookingTimePreference: CookingTimePreference | null;
  equipment: EquipmentId[];
}

/** null until the user has saved this step at least once — the whole
 * step is skippable, so "no row yet" is an expected, common state. */
export async function getFoodPreferences(database: Database): Promise<FoodPreferencesData | null> {
  const rows = await database.get<FoodPreferences>('food_preferences').query().fetch();
  const row = rows[0];
  if (!row) {
    return null;
  }
  return {
    dietaryPattern: (row.dietaryPattern as DietaryPattern) ?? null,
    allergies: row.allergies as AllergenId[],
    dislikedIngredients: row.dislikedIngredients,
    cookingTimePreference: (row.cookingTimePreference as CookingTimePreference) ?? null,
    equipment: row.equipment as EquipmentId[],
  };
}

/** Upsert — this table holds at most one row (a preferences singleton). */
export async function saveFoodPreferences(database: Database, prefs: FoodPreferencesData): Promise<void> {
  await database.write(async () => {
    const rows = await database.get<FoodPreferences>('food_preferences').query().fetch();
    const [existing] = rows;

    if (existing) {
      await existing.update((row) => {
        row.dietaryPattern = prefs.dietaryPattern ?? undefined;
        row.allergies = prefs.allergies;
        row.dislikedIngredients = prefs.dislikedIngredients;
        row.cookingTimePreference = prefs.cookingTimePreference ?? undefined;
        row.equipment = prefs.equipment;
      });
    } else {
      await database.get<FoodPreferences>('food_preferences').create((row) => {
        row.dietaryPattern = prefs.dietaryPattern ?? undefined;
        row.allergies = prefs.allergies;
        row.dislikedIngredients = prefs.dislikedIngredients;
        row.cookingTimePreference = prefs.cookingTimePreference ?? undefined;
        row.equipment = prefs.equipment;
      });
    }
  });
}
