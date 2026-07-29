import { buildShoppingList, formatIngredientQuantity, shoppingListItemKey } from '../shoppingList';
import type { PlannedMealEntry } from '../../data/plannedMeals';
import type { GroceryCategory, Ingredient, Recipe } from '../../providers/RecipeProvider';

function ingredient(overrides: Partial<Ingredient> = {}): Ingredient {
  return { name: 'egg', quantity: 1, unit: 'whole', category: 'dairy', ...overrides };
}

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: 'test-recipe',
    name: 'Test Recipe',
    mealType: 'dinner',
    description: 'A test recipe.',
    servings: 1,
    ingredients: [ingredient()],
    instructions: ['Cook it.'],
    profile: {} as Recipe['profile'],
    dietaryPatterns: [],
    allergens: [],
    timeBand: '15_to_30',
    equipment: [],
    ...overrides,
  };
}

function entry(overrides: Partial<PlannedMealEntry> = {}): PlannedMealEntry {
  return { id: 'p1', plannedDate: '2026-07-22', mealSlot: 'dinner', recipeId: 'test-recipe', ...overrides };
}

describe('shoppingListItemKey', () => {
  it('normalizes case and whitespace so equivalent names/units collide', () => {
    expect(shoppingListItemKey('Olive Oil', 'Tbsp')).toEqual(shoppingListItemKey('olive oil ', ' tbsp'));
  });

  it('keeps distinct names or units apart', () => {
    expect(shoppingListItemKey('olive oil', 'tbsp')).not.toEqual(shoppingListItemKey('olive oil', 'tsp'));
    expect(shoppingListItemKey('olive oil', 'tbsp')).not.toEqual(shoppingListItemKey('sesame oil', 'tbsp'));
  });
});

describe('buildShoppingList', () => {
  it('returns an empty list for an empty week', () => {
    expect(buildShoppingList([], new Map())).toEqual([]);
  });

  it('produces one group with one item for a single filled slot', () => {
    const r = recipe({ id: 'r1', ingredients: [ingredient({ name: 'egg', quantity: 2, unit: 'whole', category: 'dairy' })] });
    const result = buildShoppingList([entry({ recipeId: 'r1' })], new Map([['r1', r]]));

    expect(result).toEqual([
      { category: 'dairy', items: [{ key: 'egg|whole', name: 'egg', quantity: 2, unit: 'whole', category: 'dairy' }] },
    ]);
  });

  it('merges distinct ingredients from two different recipes', () => {
    const r1 = recipe({ id: 'r1', ingredients: [ingredient({ name: 'egg', quantity: 2, unit: 'whole', category: 'dairy' })] });
    const r2 = recipe({
      id: 'r2',
      ingredients: [ingredient({ name: 'spinach', quantity: 1, unit: 'cup', category: 'produce' })],
    });
    const entries = [entry({ id: 'p1', recipeId: 'r1' }), entry({ id: 'p2', recipeId: 'r2', mealSlot: 'breakfast' })];

    const result = buildShoppingList(entries, new Map([['r1', r1], ['r2', r2]]));

    expect(result.map((g) => g.category)).toEqual(['produce', 'dairy']);
    expect(result[0].items).toEqual([{ key: 'spinach|cup', name: 'spinach', quantity: 1, unit: 'cup', category: 'produce' }]);
    expect(result[1].items).toEqual([{ key: 'egg|whole', name: 'egg', quantity: 2, unit: 'whole', category: 'dairy' }]);
  });

  it('sums quantities for the same name+unit across two different filled slots', () => {
    const r = recipe({ id: 'r1', ingredients: [ingredient({ name: 'egg', quantity: 2, unit: 'whole', category: 'dairy' })] });
    const entries = [entry({ id: 'p1', recipeId: 'r1' }), entry({ id: 'p2', recipeId: 'r1', mealSlot: 'breakfast' })];

    const result = buildShoppingList(entries, new Map([['r1', r]]));

    expect(result).toEqual([
      { category: 'dairy', items: [{ key: 'egg|whole', name: 'egg', quantity: 4, unit: 'whole', category: 'dairy' }] },
    ]);
  });

  it('does not merge the same name across different units — kept as separate line items', () => {
    const r1 = recipe({
      id: 'r1',
      ingredients: [ingredient({ name: 'olive oil', quantity: 1, unit: 'tbsp', category: 'pantry' })],
    });
    const r2 = recipe({
      id: 'r2',
      ingredients: [ingredient({ name: 'olive oil', quantity: 2, unit: 'tsp', category: 'pantry' })],
    });
    const entries = [entry({ id: 'p1', recipeId: 'r1' }), entry({ id: 'p2', recipeId: 'r2', mealSlot: 'breakfast' })];

    const result = buildShoppingList(entries, new Map([['r1', r1], ['r2', r2]]));

    expect(result).toEqual([
      {
        category: 'pantry',
        items: [
          { key: 'olive oil|tbsp', name: 'olive oil', quantity: 1, unit: 'tbsp', category: 'pantry' },
          { key: 'olive oil|tsp', name: 'olive oil', quantity: 2, unit: 'tsp', category: 'pantry' },
        ],
      },
    ]);
  });

  it('follows the fixed category order and omits empty categories', () => {
    const r = recipe({
      id: 'r1',
      ingredients: [
        ingredient({ name: 'chia seeds', quantity: 1, unit: 'tsp', category: 'other' }),
        ingredient({ name: 'banana', quantity: 1, unit: 'whole', category: 'produce' }),
        ingredient({ name: 'milk', quantity: 1, unit: 'cup', category: 'dairy' }),
      ],
    });

    const result = buildShoppingList([entry({ recipeId: 'r1' })], new Map([['r1', r]]));

    expect(result.map((g) => g.category)).toEqual<GroceryCategory[]>(['produce', 'dairy', 'other']);
  });

  it('sorts items alphabetically by name within a category', () => {
    const r = recipe({
      id: 'r1',
      ingredients: [
        ingredient({ name: 'spinach', quantity: 1, unit: 'cup', category: 'produce' }),
        ingredient({ name: 'banana', quantity: 1, unit: 'whole', category: 'produce' }),
      ],
    });

    const result = buildShoppingList([entry({ recipeId: 'r1' })], new Map([['r1', r]]));

    expect(result[0].items.map((i) => i.name)).toEqual(['banana', 'spinach']);
  });

  it('skips an entry whose recipeId is missing from recipesById rather than throwing', () => {
    expect(() => buildShoppingList([entry({ recipeId: 'missing' })], new Map())).not.toThrow();
    expect(buildShoppingList([entry({ recipeId: 'missing' })], new Map())).toEqual([]);
  });
});

describe('formatIngredientQuantity', () => {
  it('rounds repeating-decimal float noise to 1 decimal place (regression, 2026-07-29 — owner caught "0.3333333333333333 Cup Raisins" in the Shopping List)', () => {
    expect(formatIngredientQuantity(1 / 3)).toBe('0.3');
    expect(formatIngredientQuantity(2 / 3)).toBe('0.7');
  });

  it('shows a whole number with no decimal point or trailing zero', () => {
    expect(formatIngredientQuantity(1)).toBe('1');
    expect(formatIngredientQuantity(2)).toBe('2');
  });

  it('preserves a clean, intentional fraction like a quarter or half cup', () => {
    expect(formatIngredientQuantity(0.25)).toBe('0.3');
    expect(formatIngredientQuantity(0.5)).toBe('0.5');
  });

  it('does not touch the raw `quantity` field buildShoppingList sums — only the formatted display copy is rounded', () => {
    const r = recipe({
      id: 'r1',
      ingredients: [ingredient({ name: 'raisins', quantity: 1 / 3, unit: 'cup', category: 'pantry' })],
    });

    // Two planned entries of the same recipe sum the raw, full-precision
    // quantity (1/3 + 1/3), not a pre-rounded one — formatting only ever
    // happens at render time, per formatIngredientQuantity's own doc
    // comment.
    const result = buildShoppingList(
      [entry({ recipeId: 'r1', id: 'p1' }), entry({ recipeId: 'r1', id: 'p2' })],
      new Map([['r1', r]])
    );
    const raisins = result[0].items[0];
    expect(raisins.quantity).toBeCloseTo(2 / 3);
    expect(formatIngredientQuantity(raisins.quantity)).toBe('0.7');
  });
});
