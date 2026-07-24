import type { NutrientKey } from './types';

/**
 * Units are encoded in each NutrientKey's own naming suffix (see
 * NutrientProfile in types.ts: `sodiumMg`, `fiberG`, `vitaminB12Mcg`, ...)
 * rather than duplicated in a second hand-maintained per-nutrient table —
 * `calories` is the one field with no unit suffix. Shared by
 * conditionEducation.ts and symptomEducation.ts (both FDA SaMD
 * educational-transparency disclosures) so a unit can never disagree
 * between the two.
 */
export function unitForNutrient(nutrient: NutrientKey): string {
  if (nutrient === 'calories') {
    return 'kcal';
  }
  if (nutrient.endsWith('Mcg')) {
    return 'mcg';
  }
  if (nutrient.endsWith('Mg')) {
    return 'mg';
  }
  if (nutrient.endsWith('G')) {
    return 'g';
  }
  return '';
}
