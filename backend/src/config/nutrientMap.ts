/**
 * Maps our NutrientProfile's numeric fields to USDA FoodData Central's
 * stable nutrient "number" field — the classic USDA SR/legacy nutrient-code
 * scheme, not FDC's internal `id`, which can differ between data types for
 * the same nutrient. `number` is the stable join key across data types.
 *
 * `addedSugarG` ("539", "Sugars, added") is Branded-Foods-only — this
 * label-declared field does not exist on Foundation/SR Legacy/Survey data
 * types at all, which is exactly why real food search is restricted to
 * Branded Foods only (see usdaClient.ts): every result this proxy returns
 * has a real shot at every field being populated, rather than silently
 * defaulting a field for an entire data type's lack of coverage. A
 * genuinely missing field on an individual Branded item (a rare malformed
 * label entry) still defaults to 0 in mapNutrients().
 */
export const USDA_NUTRIENT_NUMBERS = {
  calories: '208',
  proteinG: '203',
  fatG: '204',
  carbsG: '205',
  fiberG: '291',
  addedSugarG: '539',
  calciumMg: '301',
  ironMg: '303',
  sodiumMg: '307',
  potassiumMg: '306',
  phosphorusMg: '305',
  saturatedFatG: '606',
  transFatG: '605',
  vitaminDMcg: '328',
} as const;

/**
 * Omega-3 has no single USDA field — summed from the individual n-3 fatty
 * acids USDA does report: 18:3 n-3 (ALA), 20:5 n-3 (EPA), 22:5 n-3 (DPA),
 * 22:6 n-3 (DHA). An approximation, not a USDA-native total.
 */
export const OMEGA_3_NUTRIENT_NUMBERS = ['851', '629', '631', '621'] as const;
