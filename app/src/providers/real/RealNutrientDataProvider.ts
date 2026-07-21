import type { NutrientProfile } from '../../engine/types';
import type { FoodSummary, FoodWithNutrients, NutrientDataProvider } from '../NutrientDataProvider';
import { signedGet } from './signedFetch';

interface UsdaSearchResponse {
  results: { fdcId: number; description: string }[];
}

interface UsdaFoodResponse {
  fdcId: number;
  description: string;
  profile: NutrientProfile;
}

/**
 * Real USDA FoodData Central-backed implementation of NutrientDataProvider
 * (Phase 6) — calls the deployed backend proxy (never USDA directly; the
 * API key stays server-side) via Cognito-signed requests. Search results
 * are restricted to Branded Foods server-side (see backend/src/services/
 * usdaClient.ts) for the reasons documented there.
 *
 * **Not wired in as the app's default provider yet** — per the
 * implementation plan, that swap happens only after the owner confirms the
 * USDA key is loaded and this endpoint is reachable. Until then this class
 * exists but nothing in the app instantiates it.
 */
export class RealNutrientDataProvider implements NutrientDataProvider {
  async searchFoods(query: string): Promise<FoodSummary[]> {
    const response = await signedGet('/usda/search', { query });
    if (!response.ok) {
      throw new Error(`USDA search request failed: ${response.status}`);
    }
    const data = (await response.json()) as UsdaSearchResponse;
    return data.results.map((food) => ({
      id: String(food.fdcId),
      name: food.description,
    }));
  }

  async getNutrientProfile(foodId: string): Promise<FoodWithNutrients | null> {
    const response = await signedGet(`/usda/food/${encodeURIComponent(foodId)}`);
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`USDA food detail request failed: ${response.status}`);
    }
    const data = (await response.json()) as UsdaFoodResponse;
    return {
      id: String(data.fdcId),
      name: data.description,
      profile: data.profile,
    };
  }
}
