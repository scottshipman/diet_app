import { OMEGA_3_NUTRIENT_NUMBERS, USDA_NUTRIENT_NUMBERS } from '../config/nutrientMap';
import { inferIngredientFlags } from './ingredientFlags';

const USDA_BASE_URL = 'https://api.nal.usda.gov/fdc/v1';

export interface UsdaFoodSummary {
  fdcId: number;
  description: string;
}

export interface UsdaNutrientProfile {
  calories: number;
  sodiumMg: number;
  potassiumMg: number;
  phosphorusMg: number;
  saturatedFatG: number;
  transFatG: number;
  addedSugarG: number;
  fiberG: number;
  proteinG: number;
  omega3G: number;
  carbsG: number;
  fatG: number;
  ironMg: number;
  vitaminDMcg: number;
  calciumMg: number;
  zincMg: number;
  biotinMcg: number;
  vitaminAMcg: number;
  vitaminCMg: number;
  vitaminKMcg: number;
  vitaminB12Mcg: number;
  vitaminB6Mg: number;
  folateMcg: number;
  magnesiumMg: number;
  riboflavinMg: number;
  niacinMg: number;
  containsArtificialDyes: boolean;
  containsArtificialPreservatives: boolean;
  containsAlcohol: boolean;
}

export interface UsdaFoodDetail extends UsdaFoodSummary {
  profile: UsdaNutrientProfile;
}

interface FdcNutrientEntry {
  nutrient?: { number?: string };
  amount?: number;
}

interface FdcSearchResultItem {
  fdcId: number;
  description: string;
}

interface FdcSearchResponse {
  foods?: FdcSearchResultItem[];
}

interface FdcFoodDetailResponse {
  fdcId: number;
  description: string;
  ingredients?: string;
  foodNutrients?: FdcNutrientEntry[];
}

function findNutrientAmount(nutrients: FdcNutrientEntry[], nutrientNumber: string): number {
  const entry = nutrients.find((n) => n.nutrient?.number === nutrientNumber);
  return entry?.amount ?? 0;
}

function mapNutrients(detail: FdcFoodDetailResponse): UsdaNutrientProfile {
  const nutrients = detail.foodNutrients ?? [];

  const omega3G = OMEGA_3_NUTRIENT_NUMBERS.reduce(
    (sum, nutrientNumber) => sum + findNutrientAmount(nutrients, nutrientNumber),
    0,
  );

  return {
    calories: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.calories),
    proteinG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.proteinG),
    fatG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.fatG),
    carbsG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.carbsG),
    fiberG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.fiberG),
    addedSugarG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.addedSugarG),
    calciumMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.calciumMg),
    ironMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.ironMg),
    sodiumMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.sodiumMg),
    potassiumMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.potassiumMg),
    phosphorusMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.phosphorusMg),
    saturatedFatG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.saturatedFatG),
    transFatG: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.transFatG),
    vitaminDMcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminDMcg),
    zincMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.zincMg),
    // Biotin has no confidently-known USDA nutrient number mapped (see
    // nutrientMap.ts) — always 0 rather than risking a wrong nutrient's
    // value under biotin's name.
    biotinMcg: 0,
    vitaminAMcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminAMcg),
    vitaminCMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminCMg),
    vitaminKMcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminKMcg),
    vitaminB12Mcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminB12Mcg),
    vitaminB6Mg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.vitaminB6Mg),
    folateMcg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.folateMcg),
    magnesiumMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.magnesiumMg),
    riboflavinMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.riboflavinMg),
    niacinMg: findNutrientAmount(nutrients, USDA_NUTRIENT_NUMBERS.niacinMg),
    omega3G,
    ...inferIngredientFlags(detail.ingredients),
  };
}

/**
 * Restricted to Branded Foods only (owner-confirmed, Phase 6) — the only
 * USDA data type with label-declared added sugar and free-text ingredient
 * lists (needed for the flag heuristic in ingredientFlags.ts). Foundation/
 * SR Legacy/Survey data lack both, which would otherwise force silent
 * defaults on safety-relevant fields for a much larger share of results.
 */
export async function searchUsdaFoods(query: string, apiKey: string): Promise<UsdaFoodSummary[]> {
  const url = `${USDA_BASE_URL}/foods/search?api_key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      dataType: ['Branded'],
      pageSize: 25,
    }),
  });

  if (!response.ok) {
    throw new Error(`USDA FDC search failed: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as FdcSearchResponse;
  return (data.foods ?? []).map((food) => ({
    fdcId: food.fdcId,
    description: food.description,
  }));
}

export async function getUsdaFoodDetail(fdcId: number, apiKey: string): Promise<UsdaFoodDetail | null> {
  const url = `${USDA_BASE_URL}/food/${fdcId}?api_key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url);

  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`USDA FDC food detail failed: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as FdcFoodDetailResponse;
  return {
    fdcId: data.fdcId,
    description: data.description,
    profile: mapNutrients(data),
  };
}
