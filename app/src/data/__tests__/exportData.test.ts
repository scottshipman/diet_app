import { createDatabase } from '../database';
import { buildLocalDataExport } from '../exportData';
import { saveUserConditionSelections } from '../userConditions';
import { saveUserSymptomEntries } from '../userSymptoms';
import { saveFoodPreferences } from '../foodPreferences';
import { saveNotificationPreferences } from '../notificationPreferences';
import { logManualFoodEntry } from '../foodLog';
import { grantHealthDataConsent } from '../healthDataConsent';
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

describe('buildLocalDataExport', () => {
  it('returns empty-but-well-shaped data when nothing has been saved', async () => {
    const database = createDatabase();

    const result = await buildLocalDataExport(database);

    expect(result.contentVersion).toBe(1);
    expect(typeof result.exportedAt).toBe('string');
    expect(result.conditions).toEqual([]);
    expect(result.symptoms).toEqual([]);
    expect(result.foodPreferences).toBeNull();
    expect(result.notificationPreferences).toBeNull();
    expect(result.foodLog).toEqual([]);
    expect(result.healthDataConsent).toEqual({ granted: false, consentVersion: null, grantedAt: null });
  });

  it('includes real conditions, symptoms, preferences, and tracker history', async () => {
    const database = createDatabase();

    await saveUserConditionSelections(database, [{ conditionId: 'hypertension' }, { conditionId: 'ckd' }]);
    await saveUserSymptomEntries(database, [{ symptomId: 'persistent-fatigue', frequency: 'occasional' }]);
    await saveFoodPreferences(database, {
      dietaryPattern: 'vegetarian',
      allergies: ['milk'],
      dislikedIngredients: ['cilantro'],
      cookingTimePreference: 'under_15',
      equipment: ['stovetop'],
    });
    await saveNotificationPreferences(database, {
      weeklyReminderDay: 'monday',
      weeklyReminderTime: '18:00',
      mealCheckInsEnabled: true,
      mealCheckInGranularity: 'digest',
    });
    await logManualFoodEntry(database, {
      foodName: 'Banana, 1 medium',
      mealSlot: 'breakfast',
      portionScale: 1,
      perServingProfile: profile(),
    });
    await grantHealthDataConsent(database);

    const result = await buildLocalDataExport(database);

    expect(result.conditions).toEqual([{ conditionId: 'hypertension', notes: undefined }, { conditionId: 'ckd', notes: undefined }]);
    expect(result.symptoms).toEqual([{ symptomId: 'persistent-fatigue', frequency: 'occasional', notes: undefined }]);
    expect(result.foodPreferences?.dietaryPattern).toBe('vegetarian');
    expect(result.notificationPreferences?.weeklyReminderDay).toBe('monday');
    expect(result.foodLog).toHaveLength(1);
    expect(result.foodLog[0].description).toBe('Banana, 1 medium');
    expect(result.healthDataConsent.granted).toBe(true);
    expect(typeof result.healthDataConsent.grantedAt).toBe('string');
  });

  it('produces valid JSON with no circular references or unserializable values', async () => {
    const database = createDatabase();
    await saveUserConditionSelections(database, [{ conditionId: 'hypertension' }]);
    await logManualFoodEntry(database, {
      foodName: 'Test food',
      mealSlot: 'lunch',
      portionScale: 1,
      perServingProfile: profile(),
    });

    const result = await buildLocalDataExport(database);

    expect(() => JSON.stringify(result)).not.toThrow();
  });
});
