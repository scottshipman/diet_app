import type { FoodSummary, FoodWithNutrients, NutrientDataProvider } from '../NutrientDataProvider';
import { MOCK_FOODS } from './foods';

/**
 * Mock NutrientDataProvider — canned data only, no network calls. Used
 * everywhere until Phase 6's real USDA-backed implementation lands behind
 * the same interface (src/providers/real).
 */
export class MockNutrientDataProvider implements NutrientDataProvider {
  private readonly foods: FoodWithNutrients[];

  constructor(foods: FoodWithNutrients[] = MOCK_FOODS) {
    this.foods = foods;
  }

  async searchFoods(query: string): Promise<FoodSummary[]> {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return this.foods.map(({ id, name }) => ({ id, name }));
    }
    return this.foods
      .filter((food) => food.name.toLowerCase().includes(normalized))
      .map(({ id, name }) => ({ id, name }));
  }

  async getNutrientProfile(foodId: string): Promise<FoodWithNutrients | null> {
    return this.foods.find((food) => food.id === foodId) ?? null;
  }
}
