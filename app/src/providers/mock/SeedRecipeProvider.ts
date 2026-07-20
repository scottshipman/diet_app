import type { Recipe, RecipeProvider, RecipeSummary } from '../RecipeProvider';
import { SEED_RECIPES } from './recipes';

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
    const matches = normalized
      ? this.recipes.filter((recipe) => recipe.name.toLowerCase().includes(normalized))
      : this.recipes;
    return matches.map(({ id, name, mealType }) => ({ id, name, mealType }));
  }

  async getRecipe(id: string): Promise<Recipe | null> {
    return this.recipes.find((recipe) => recipe.id === id) ?? null;
  }
}
