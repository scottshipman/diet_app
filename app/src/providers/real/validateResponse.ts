import type { NutrientProfile } from '../../engine/types';

/** Numeric fields of NutrientProfile -- kept as an explicit list (rather than
 * deriving it from the type at runtime, which isn't possible) so a
 * malformed backend response is caught here instead of surfacing as
 * `NaN`/`undefined` deep in the evaluator. */
const NUTRIENT_PROFILE_NUMBER_FIELDS: (keyof NutrientProfile)[] = [
  'calories',
  'sodiumMg',
  'potassiumMg',
  'phosphorusMg',
  'saturatedFatG',
  'transFatG',
  'addedSugarG',
  'fiberG',
  'proteinG',
  'omega3G',
  'carbsG',
  'fatG',
  'ironMg',
  'vitaminDMcg',
  'calciumMg',
  'zincMg',
  'biotinMcg',
  'vitaminAMcg',
  'vitaminCMg',
  'vitaminKMcg',
  'vitaminB12Mcg',
  'vitaminB6Mg',
  'folateMcg',
  'magnesiumMg',
  'riboflavinMg',
  'niacinMg',
];

const NUTRIENT_PROFILE_BOOLEAN_FIELDS: (keyof NutrientProfile)[] = [
  'containsArtificialDyes',
  'containsArtificialPreservatives',
  'containsAlcohol',
];

export function isNutrientProfile(value: unknown): value is NutrientProfile {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    NUTRIENT_PROFILE_NUMBER_FIELDS.every((field) => typeof record[field] === 'number') &&
    NUTRIENT_PROFILE_BOOLEAN_FIELDS.every((field) => typeof record[field] === 'boolean')
  );
}

export interface ExplainResponse {
  explanation: string;
}

export function isExplainResponse(value: unknown): value is ExplainResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  return typeof (value as Record<string, unknown>).explanation === 'string';
}

export interface SuggestResponse {
  picks: { recipeId: string; reason: string }[];
}

export function isSuggestResponse(value: unknown): value is SuggestResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { picks } = value as Record<string, unknown>;
  return (
    Array.isArray(picks) &&
    picks.every(
      (pick) =>
        typeof pick === 'object' &&
        pick !== null &&
        typeof (pick as Record<string, unknown>).recipeId === 'string' &&
        typeof (pick as Record<string, unknown>).reason === 'string',
    )
  );
}

export interface UsdaSearchResponse {
  results: { fdcId: number; description: string }[];
}

export function isUsdaSearchResponse(value: unknown): value is UsdaSearchResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { results } = value as Record<string, unknown>;
  return (
    Array.isArray(results) &&
    results.every(
      (food) =>
        typeof food === 'object' &&
        food !== null &&
        typeof (food as Record<string, unknown>).fdcId === 'number' &&
        typeof (food as Record<string, unknown>).description === 'string',
    )
  );
}

export interface UsdaFoodResponse {
  fdcId: number;
  description: string;
  profile: NutrientProfile;
}

export function isUsdaFoodResponse(value: unknown): value is UsdaFoodResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.fdcId === 'number' &&
    typeof record.description === 'string' &&
    isNutrientProfile(record.profile)
  );
}
