import type { NutrientProfile } from '../engine/types';

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface RecipeSummary {
  id: string;
  name: string;
  mealType: MealType;
}

export interface Recipe extends RecipeSummary {
  description: string;
  servings: number;
  ingredients: string[];
  instructions: string[];
  /** Per-serving nutrient profile — reuses the engine's NutrientProfile
   * type directly so a recipe is evaluable with no adapter/mapping step. */
  profile: NutrientProfile;
}

/**
 * Recipe content lookup, per the architecture doc's provider layer.
 * The Phase 4 seed implementation (src/providers/mock) returns a fixed
 * hand-entered corpus; a later phase would add a real implementation
 * (MyPlate Kitchen / Nutrition.gov ingestion, contingent on confirming
 * bulk-access terms per the PRD's flagged risk) behind this same
 * interface, once those terms are actually confirmed — see PRD §4.
 */
export interface RecipeProvider {
  searchRecipes(query: string): Promise<RecipeSummary[]>;
  getRecipe(id: string): Promise<Recipe | null>;
}
