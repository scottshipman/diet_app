import type { FoodSummary, FoodWithNutrients, NutrientDataProvider } from '../NutrientDataProvider';
import { signedGet } from './signedFetch';
import { isUsdaFoodResponse, isUsdaSearchResponse } from './validateResponse';

/**
 * Real USDA FoodData Central-backed implementation of NutrientDataProvider
 * (Phase 6) — calls the deployed backend proxy (never USDA directly; the
 * API key stays server-side) via Cognito-signed requests. Search spans
 * Branded/Foundation/SR Legacy server-side (see backend/src/services/
 * usdaClient.ts) as of the 2026-07-22 widening.
 *
 * **Wired in as `AddLogEntryScreen`'s default provider since 2026-07-22**,
 * once the owner confirmed the backend was deployed and the USDA key was
 * loaded — see app/README.md "Tracker notes". Unlike the mock catalog it
 * replaced, `searchFoods('')` is not a meaningful "browse all" here — the
 * backend 400s on a missing/empty `query` param rather than trying to page
 * a 400MB+ corpus, so callers must skip the request entirely on an empty
 * query (see `AddLogEntryScreen`'s search effect).
 */
export class RealNutrientDataProvider implements NutrientDataProvider {
  async searchFoods(query: string): Promise<FoodSummary[]> {
    const response = await signedGet('/usda/search', { query });
    if (!response.ok) {
      throw new Error(`USDA search request failed: ${response.status}`);
    }
    const data: unknown = await response.json();
    if (!isUsdaSearchResponse(data)) {
      throw new Error('USDA search response was not in the expected shape');
    }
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
    const data: unknown = await response.json();
    if (!isUsdaFoodResponse(data)) {
      throw new Error('USDA food detail response was not in the expected shape');
    }
    return {
      id: String(data.fdcId),
      name: data.description,
      profile: data.profile,
    };
  }
}
