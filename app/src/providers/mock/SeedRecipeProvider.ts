import type { Recipe, RecipeProvider, RecipeSummary } from '../RecipeProvider';
import { SEED_RECIPES } from './recipes';

/**
 * Keyword match against name, description, and ingredient names (owner-
 * requested widening from name-only) — lets "cilantro" or "quinoa" surface
 * a recipe even when that word isn't in its title. `normalized` is already
 * trimmed/lowercased by the caller.
 */
function matchesKeyword(recipe: Recipe, normalized: string): boolean {
  if (recipe.name.toLowerCase().includes(normalized)) {
    return true;
  }
  if (recipe.description.toLowerCase().includes(normalized)) {
    return true;
  }
  return recipe.ingredients.some((ingredient) => ingredient.name.toLowerCase().includes(normalized));
}

/**
 * Seed RecipeProvider — a fixed, hand-entered corpus, no network calls.
 * Stands in for a real MyPlate Kitchen/Nutrition.gov-backed implementation
 * until USDA/NAL bulk-access terms are confirmed (PRD §4's flagged risk).
 */
export class SeedRecipeProvider implements RecipeProvider {
  private readonly recipes: Recipe[];

  constructor(recipes: Recipe[] = SEED_RECIPES) {
    this.recipes = recipes;
  }

  async searchRecipes(query: string): Promise<RecipeSummary[]> {
    const normalized = query.trim().toLowerCase();
    const matches = normalized ? this.recipes.filter((recipe) => matchesKeyword(recipe, normalized)) : this.recipes;
    return matches.map(({ id, name, mealType }) => ({ id, name, mealType }));
  }

  async getRecipe(id: string): Promise<Recipe | null> {
    return this.recipes.find((recipe) => recipe.id === id) ?? null;
  }
}
