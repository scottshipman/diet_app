import type { NutrientProfile } from '../engine/types';

export interface FoodSummary {
  id: string;
  name: string;
}

export interface FoodWithNutrients extends FoodSummary {
  profile: NutrientProfile;
}

/**
 * Nutrient ground-truth lookup, per the architecture doc's provider layer.
 * The Phase 3 mock implementation (src/providers/mock) returns canned data
 * for a fixed food set; Phase 6 adds a real USDA FoodData Central-backed
 * implementation (src/providers/real) behind this same interface, callable
 * from the exact same call sites — only swap it in once the owner confirms
 * the USDA key is loaded and the backend endpoint is reachable (see
 * implementation plan, Phase 6).
 */
export interface NutrientDataProvider {
  searchFoods(query: string): Promise<FoodSummary[]>;
  getNutrientProfile(foodId: string): Promise<FoodWithNutrients | null>;
}
