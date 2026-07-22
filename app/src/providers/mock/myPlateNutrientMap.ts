import type { NutrientKey } from '../../engine/types';

/**
 * Maps MyPlate.food's `#recipe-data` nutrition array's stable `key` field
 * (e.g. `"total_calories"`, `"vitamin_b12"`) onto this app's `NutrientProfile`
 * field names — same "stable key, not display text" join strategy as
 * `backend/src/config/nutrientMap.ts` uses for USDA's nutrient `number`.
 * Verified against real sampled pages (2-step-chicken, chicken-and-dumplings)
 * during this ingestion's scoping — see app/README.md "MyPlate ingestion
 * notes" for the full sample.
 */
export const MYPLATE_NUTRIENT_KEY_MAP: Partial<Record<string, NutrientKey>> = {
  total_calories: 'calories',
  total_fat: 'fatG',
  saturated_fat: 'saturatedFatG',
  carbohydrates: 'carbsG',
  dietary_fiber: 'fiberG',
  added_sugars: 'addedSugarG',
  protein: 'proteinG',
  calcium: 'calciumMg',
  potassium: 'potassiumMg',
  sodium: 'sodiumMg',
  iron: 'ironMg',
  magnesium: 'magnesiumMg',
  phosphorus: 'phosphorusMg',
  zinc: 'zincMg',
  vitamin_a: 'vitaminAMcg',
  vitamin_b6: 'vitaminB6Mg',
  vitamin_b12: 'vitaminB12Mcg',
  vitamin_c: 'vitaminCMg',
  vitamin_d: 'vitaminDMcg',
  vitamin_k: 'vitaminKMcg',
  folate: 'folateMcg',
  riboflavin: 'riboflavinMg',
  niacin: 'niacinMg',
};

/**
 * Summed into `omega3G` (same additive treatment as
 * `backend/src/config/nutrientMap.ts`'s `OMEGA_3_NUTRIENT_NUMBERS`) rather
 * than mapped 1:1 — this app models omega-3 as one total, not per-fatty-acid.
 */
export const MYPLATE_OMEGA_3_KEYS = ['omega_3_epa', 'omega_3_dha', 'a_linoleic_acid'];

// `transFatG`/`biotinMcg` have no entry in this map — MyPlate's nutrition
// data never reports either, so buildNutrientProfileFromMyPlate() (in
// myPlateIngestion.ts) leaves them at its universal 0 default. Same
// fallback mapNutrients()/the USDA snapshot builder use for fields their
// own source doesn't confidently report either (see nutrientMap.ts's
// biotin doc comment). Trans fat is now rare/near-eliminated in U.S.
// foods, so a 0 default here is low real-world risk.
