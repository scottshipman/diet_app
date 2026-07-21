import type { NutrientProfile } from '../engine/types';
import type { AllergenId, CookingTimePreference, DietaryPattern, EquipmentId } from '../content/foodPreferenceOptions';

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
  /**
   * Food-preference tags (Phase 8) — reuse the exact same enums the Phase 2
   * food-preferences onboarding step already captures, so
   * `engine/mealSuggestionFilter.ts` can match a recipe against a user's
   * saved `FoodPreferencesData` with no adapter/mapping step, same
   * reasoning as `profile` above.
   *
   * Hand-tagged per recipe from its own ingredients/instructions (same
   * engineering-judgment status as the cooking-time/equipment taxonomy
   * itself, per app/README.md "Food preferences notes") — not sourced from
   * an authoritative diet-classification dataset. `dietaryPatterns` lists
   * every pattern this recipe is compatible with (e.g. a vegan recipe is
   * also vegetarian/pescatarian/flexitarian/omnivore-compatible);
   * `allergens` lists Big-9+lactose/gluten allergens actually present, for
   * a hard safety-exclude; `timeBand`/`equipment` mirror the onboarding
   * step's own options.
   */
  dietaryPatterns: DietaryPattern[];
  allergens: AllergenId[];
  timeBand: CookingTimePreference;
  equipment: EquipmentId[];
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
