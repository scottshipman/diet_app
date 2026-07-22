import { filterCandidateRecipes, rankFavoritesFirst } from '../mealSuggestionFilter';
import type { FoodPreferencesData } from '../../data/foodPreferences';
import type { Recipe } from '../../providers/RecipeProvider';
import type { NutrientProfile } from '../types';

function profile(overrides: Partial<NutrientProfile> = {}): NutrientProfile {
  return {
    calories: 200,
    sodiumMg: 100,
    potassiumMg: 200,
    phosphorusMg: 100,
    saturatedFatG: 1,
    transFatG: 0,
    addedSugarG: 0,
    fiberG: 2,
    proteinG: 5,
    omega3G: 0.1,
    carbsG: 20,
    fatG: 5,
    ironMg: 2,
    vitaminDMcg: 2,
    calciumMg: 100,
    zincMg: 1,
    biotinMcg: 1,
    vitaminAMcg: 1,
    vitaminCMg: 1,
    vitaminKMcg: 1,
    vitaminB12Mcg: 1,
    vitaminB6Mg: 1,
    folateMcg: 1,
    magnesiumMg: 1,
    riboflavinMg: 1,
    niacinMg: 1,
    containsArtificialDyes: false,
    containsArtificialPreservatives: false,
    containsAlcohol: false,
    ...overrides,
  };
}

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: 'test-recipe',
    name: 'Test Recipe',
    mealType: 'dinner',
    description: 'A test recipe.',
    servings: 1,
    ingredients: [
      { name: 'salt', quantity: 1, unit: 'tsp', category: 'condiments_spices' },
      { name: 'pepper', quantity: 1, unit: 'tsp', category: 'condiments_spices' },
    ],
    instructions: ['Cook it.'],
    profile: profile(),
    dietaryPatterns: ['omnivore', 'flexitarian'],
    allergens: [],
    timeBand: '15_to_30',
    equipment: ['stovetop'],
    ...overrides,
  };
}

function preferences(overrides: Partial<FoodPreferencesData> = {}): FoodPreferencesData {
  return {
    dietaryPattern: null,
    allergies: [],
    dislikedIngredients: [],
    cookingTimePreference: null,
    equipment: [],
    ...overrides,
  };
}

describe('filterCandidateRecipes', () => {
  it('excludes a recipe that conflicts with an active condition', () => {
    const conflicting = recipe({ id: 'salty', profile: profile({ sodiumMg: 3600 }) });
    const fine = recipe({ id: 'fine', profile: profile({ sodiumMg: 100 }) });

    const result = filterCandidateRecipes([conflicting, fine], ['hypertension'], null);

    expect(result.map((r) => r.id)).toEqual(['fine']);
  });

  it('keeps a "caution" recipe — only "conflict" is a hard exclude', () => {
    // Between the caution threshold and the outright ceiling for sodium (2300mg).
    const caution = recipe({ id: 'caution', profile: profile({ sodiumMg: 2000 }) });

    const result = filterCandidateRecipes([caution], ['hypertension'], null);

    expect(result.map((r) => r.id)).toEqual(['caution']);
  });

  it('excludes a recipe whose dietary pattern does not match the user preference', () => {
    const vegan = recipe({ id: 'vegan-dish', dietaryPatterns: ['vegan', 'vegetarian', 'flexitarian', 'omnivore'] });
    const meat = recipe({ id: 'meat-dish', dietaryPatterns: ['flexitarian', 'omnivore'] });

    const result = filterCandidateRecipes([vegan, meat], [], preferences({ dietaryPattern: 'vegan' }));

    expect(result.map((r) => r.id)).toEqual(['vegan-dish']);
  });

  it('excludes a recipe containing an allergen the user selected', () => {
    const withPeanuts = recipe({ id: 'peanut-dish', allergens: ['peanuts'] });
    const safe = recipe({ id: 'safe-dish', allergens: [] });

    const result = filterCandidateRecipes([withPeanuts, safe], [], preferences({ allergies: ['peanuts'] }));

    expect(result.map((r) => r.id)).toEqual(['safe-dish']);
  });

  it('excludes a recipe whose ingredients contain a disliked ingredient, case-insensitively', () => {
    const withCilantro = recipe({
      id: 'cilantro-dish',
      ingredients: [
        { name: 'fresh Cilantro', quantity: 2, unit: 'tbsp', category: 'produce' },
        { name: 'lime', quantity: 1, unit: 'whole', category: 'produce' },
      ],
    });
    const safe = recipe({
      id: 'safe-dish',
      ingredients: [
        { name: 'salt', quantity: 1, unit: 'tsp', category: 'condiments_spices' },
        { name: 'pepper', quantity: 1, unit: 'tsp', category: 'condiments_spices' },
      ],
    });

    const result = filterCandidateRecipes([withCilantro, safe], [], preferences({ dislikedIngredients: ['cilantro'] }));

    expect(result.map((r) => r.id)).toEqual(['safe-dish']);
  });

  it('does not filter on cookingTimePreference or equipment — those are soft signals, not hard excludes', () => {
    const slow = recipe({ id: 'slow-dish', timeBand: 'over_60', equipment: ['slow_cooker'] });

    const result = filterCandidateRecipes(
      [slow],
      [],
      preferences({ cookingTimePreference: 'under_15', equipment: ['no_cook'] }),
    );

    expect(result.map((r) => r.id)).toEqual(['slow-dish']);
  });

  it('returns every recipe unchanged with no active conditions and no saved preferences', () => {
    const a = recipe({ id: 'a' });
    const b = recipe({ id: 'b' });

    const result = filterCandidateRecipes([a, b], [], null);

    expect(result.map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('hard-filters to the given meal type when one is passed (Phase 11 planner slots)', () => {
    const breakfast = recipe({ id: 'breakfast-dish', mealType: 'breakfast' });
    const dinner = recipe({ id: 'dinner-dish', mealType: 'dinner' });

    const result = filterCandidateRecipes([breakfast, dinner], [], null, undefined, 'breakfast');

    expect(result.map((r) => r.id)).toEqual(['breakfast-dish']);
  });

  it('applies no meal-type filtering when none is passed (Cookbook\'s free-text suggestions)', () => {
    const breakfast = recipe({ id: 'breakfast-dish', mealType: 'breakfast' });
    const dinner = recipe({ id: 'dinner-dish', mealType: 'dinner' });

    const result = filterCandidateRecipes([breakfast, dinner], [], null);

    expect(result.map((r) => r.id)).toEqual(['breakfast-dish', 'dinner-dish']);
  });
});

describe('rankFavoritesFirst', () => {
  it('sorts favorited recipes ahead of non-favorited ones', () => {
    const a = recipe({ id: 'a' });
    const b = recipe({ id: 'b' });
    const c = recipe({ id: 'c' });

    const result = rankFavoritesFirst([a, b, c], new Set(['c']));

    expect(result.map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });

  it('does not exclude non-favorited recipes', () => {
    const a = recipe({ id: 'a' });
    const b = recipe({ id: 'b' });

    const result = rankFavoritesFirst([a, b], new Set());

    expect(result.map((r) => r.id).sort()).toEqual(['a', 'b']);
  });

  it('preserves relative order within each group (stable sort)', () => {
    const a = recipe({ id: 'a' });
    const b = recipe({ id: 'b' });
    const c = recipe({ id: 'c' });
    const d = recipe({ id: 'd' });

    const result = rankFavoritesFirst([a, b, c, d], new Set(['b', 'd']));

    expect(result.map((r) => r.id)).toEqual(['b', 'd', 'a', 'c']);
  });
});
