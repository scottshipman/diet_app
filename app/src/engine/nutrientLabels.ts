import type { NutrientKey } from './types';

/**
 * Shared human-readable label per `NutrientKey` — added in Phase 9 for
 * `symptomCorrelation.ts`'s facts (which, unlike condition-rules.json's
 * rules, have no per-rule `label` field of their own to reuse). Covers
 * every `NutrientKey`, not just the ones Phase 9 needs, so this stays the
 * one place a nutrient's display name is decided.
 */
export const NUTRIENT_LABELS: Record<NutrientKey, string> = {
  calories: 'Calories',
  sodiumMg: 'Sodium',
  potassiumMg: 'Potassium',
  phosphorusMg: 'Phosphorus',
  saturatedFatG: 'Saturated fat',
  transFatG: 'Trans fat',
  addedSugarG: 'Added sugar',
  fiberG: 'Fiber',
  proteinG: 'Protein',
  omega3G: 'Omega-3',
  carbsG: 'Carbohydrates',
  fatG: 'Fat',
  ironMg: 'Iron',
  vitaminDMcg: 'Vitamin D',
  calciumMg: 'Calcium',
  zincMg: 'Zinc',
  biotinMcg: 'Biotin',
  vitaminAMcg: 'Vitamin A',
  vitaminCMg: 'Vitamin C',
  vitaminKMcg: 'Vitamin K',
  vitaminB12Mcg: 'Vitamin B12',
  vitaminB6Mg: 'Vitamin B6',
  folateMcg: 'Folate',
  magnesiumMg: 'Magnesium',
  riboflavinMg: 'Riboflavin (B2)',
  niacinMg: 'Niacin (B3)',
};
