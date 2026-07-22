import type { PlannedMealEntry } from '../data/plannedMeals';
import type { GroceryCategory, Recipe } from '../providers/RecipeProvider';

export interface ShoppingListItem {
  key: string;
  name: string;
  quantity: number;
  unit: string;
  category: GroceryCategory;
}

export interface ShoppingListGroup {
  category: GroceryCategory;
  items: ShoppingListItem[];
}

export const GROCERY_CATEGORY_LABEL: Record<GroceryCategory, string> = {
  produce: 'Produce',
  protein: 'Protein',
  dairy: 'Dairy',
  pantry: 'Pantry',
  frozen: 'Frozen',
  bakery: 'Bakery',
  condiments_spices: 'Condiments & Spices',
  other: 'Other',
};

const CATEGORY_ORDER: GroceryCategory[] = [
  'produce',
  'protein',
  'dairy',
  'pantry',
  'frozen',
  'bakery',
  'condiments_spices',
  'other',
];

/**
 * The same key the persisted-checks data layer uses
 * (data/shoppingListChecks.ts) — normalized so "Olive Oil" and
 * "olive oil " collide, but two different units of the same ingredient
 * (e.g. "olive oil" in tbsp vs tsp across two recipes) never silently
 * merge into one number.
 */
export function shoppingListItemKey(name: string, unit: string): string {
  return `${name.trim().toLowerCase()}|${unit.trim().toLowerCase()}`;
}

/**
 * The "Generate shopping list" action's core: consolidates every filled
 * planner slot's recipe ingredients into a de-duplicated, category-grouped
 * list, summed by name+unit (per the implementation plan's explicit
 * "sums by name+unit" spec — two different units of the same-named
 * ingredient stay as separate line items rather than being converted and
 * merged). Pure/synchronous — `entries` and `recipesById` are exactly the
 * shapes PlannerScreen/ShoppingListScreen already load for themselves. An
 * entry whose recipeId isn't in `recipesById` is skipped, not thrown on,
 * same defensive posture as PlannerScreen's own null-filter.
 */
export function buildShoppingList(entries: PlannedMealEntry[], recipesById: Map<string, Recipe>): ShoppingListGroup[] {
  const itemsByKey = new Map<string, ShoppingListItem>();

  for (const entry of entries) {
    const recipe = recipesById.get(entry.recipeId);
    if (!recipe) {
      continue;
    }
    for (const ingredient of recipe.ingredients) {
      const key = shoppingListItemKey(ingredient.name, ingredient.unit);
      const existing = itemsByKey.get(key);
      if (existing) {
        existing.quantity += ingredient.quantity;
        continue;
      }
      itemsByKey.set(key, {
        key,
        name: ingredient.name,
        quantity: ingredient.quantity,
        unit: ingredient.unit,
        category: ingredient.category,
      });
    }
  }

  const itemsByCategory = new Map<GroceryCategory, ShoppingListItem[]>();
  for (const item of itemsByKey.values()) {
    const bucket = itemsByCategory.get(item.category);
    if (bucket) {
      bucket.push(item);
    } else {
      itemsByCategory.set(item.category, [item]);
    }
  }

  const groups: ShoppingListGroup[] = [];
  for (const category of CATEGORY_ORDER) {
    const items = itemsByCategory.get(category);
    if (!items || items.length === 0) {
      continue;
    }
    items.sort((a, b) => a.name.localeCompare(b.name));
    groups.push({ category, items });
  }
  return groups;
}
