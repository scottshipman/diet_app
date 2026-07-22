import type { NutrientKey, NutrientProfile } from '../../engine/types';
import type { AllergenId, CookingTimePreference, DietaryPattern, EquipmentId } from '../../content/foodPreferenceOptions';
import type { GroceryCategory, Ingredient, MealType, Recipe } from '../RecipeProvider';
import { MYPLATE_NUTRIENT_KEY_MAP, MYPLATE_OMEGA_3_KEYS } from './myPlateNutrientMap';

/** What the ingestion script (app/scripts/ingestMyPlateRecipes.ts) extracts
 * per recipe page — see that script for where each field comes from
 * (the page's embedded `#recipe-data` JSON blob plus the schema.org
 * Recipe JSON-LD block's `recipeCategory`/`recipeInstructions`). Kept as
 * a plain data shape here (not importing the script) so these mapping
 * functions stay unit-testable with hand-built fixtures, no network/HTML
 * involved. */
export interface MyPlateScrapedRecipe {
  slug: string;
  name: string;
  description: string;
  yieldText: string;
  recipeCategory: string | null;
  instructions: string[];
  ingredients: { text: string; note: string | null }[];
  nutrition: { key: string; amount: number }[];
}

// ---------------------------------------------------------------------
// Ingredient line parsing
// ---------------------------------------------------------------------

const UNIT_ALIASES: Record<string, string> = {
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  tbsp: 'tbsp',
  tbsps: 'tbsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  tsp: 'tsp',
  tsps: 'tsp',
  cup: 'cup',
  cups: 'cup',
  ounce: 'oz',
  ounces: 'oz',
  oz: 'oz',
  pound: 'lb',
  pounds: 'lb',
  lb: 'lb',
  lbs: 'lb',
  can: 'can',
  cans: 'can',
  jar: 'jar',
  jars: 'jar',
  package: 'package',
  packages: 'package',
  pkg: 'package',
  clove: 'clove',
  cloves: 'clove',
  slice: 'slice',
  slices: 'slice',
  piece: 'piece',
  pieces: 'piece',
  pinch: 'pinch',
  pinches: 'pinch',
  quart: 'quart',
  quarts: 'quart',
  pint: 'pint',
  pints: 'pint',
  gallon: 'gallon',
  gallons: 'gallon',
  gram: 'g',
  grams: 'g',
  g: 'g',
  kilogram: 'kg',
  kilograms: 'kg',
  kg: 'kg',
  liter: 'l',
  liters: 'l',
  l: 'l',
  milliliter: 'ml',
  milliliters: 'ml',
  ml: 'ml',
  bunch: 'bunch',
  bunches: 'bunch',
  head: 'head',
  heads: 'head',
  stalk: 'stalk',
  stalks: 'stalk',
};

function parseLeadingQuantity(text: string): { quantity: number; rest: string } {
  const mixed = text.match(/^(\d+)\s+(\d+)\/(\d+)\s+(.*)$/);
  if (mixed) {
    const [, whole, num, denom, rest] = mixed;
    return { quantity: Number(whole) + Number(num) / Number(denom), rest };
  }
  const fraction = text.match(/^(\d+)\/(\d+)\s+(.*)$/);
  if (fraction) {
    const [, num, denom, rest] = fraction;
    return { quantity: Number(num) / Number(denom), rest };
  }
  const decimal = text.match(/^(\d+(?:\.\d+)?)\s+(.*)$/);
  if (decimal) {
    const [, amount, rest] = decimal;
    return { quantity: Number(amount), rest };
  }
  return { quantity: 1, rest: text };
}

const CATEGORY_KEYWORDS: [GroceryCategory, string[]][] = [
  [
    'protein',
    [
      'chicken', 'turkey', 'beef', 'pork', 'bacon', 'sausage', 'ham', 'salmon', 'tuna', 'shrimp', 'fish', 'cod',
      'tilapia', 'egg', 'tofu', 'beans', 'lentil', 'chickpea', 'peanut butter', 'steak', 'ground meat',
    ],
  ],
  [
    'dairy',
    ['milk', 'cheese', 'yogurt', 'butter', 'cream', 'sour cream', 'cottage cheese'],
  ],
  [
    'produce',
    [
      'onion', 'garlic', 'tomato', 'pepper', 'lettuce', 'spinach', 'carrot', 'celery', 'broccoli', 'zucchini',
      'cucumber', 'apple', 'banana', 'lemon', 'lime', 'orange', 'berries', 'berry', 'potato', 'mushroom', 'corn',
      'squash', 'avocado', 'cabbage', 'kale', 'herb', 'cilantro', 'parsley', 'basil', 'ginger',
    ],
  ],
  [
    'bakery',
    ['bread', 'tortilla', 'bun', 'roll', 'bagel', 'pita'],
  ],
  [
    'frozen',
    ['frozen'],
  ],
  [
    'condiments_spices',
    [
      'salt', 'pepper', 'spice', 'seasoning', 'sauce', 'vinegar', 'mustard', 'mayonnaise', 'ketchup', 'oil',
      'cumin', 'paprika', 'cinnamon', 'oregano', 'thyme', 'chili powder', 'vanilla',
    ],
  ],
  [
    'pantry',
    [
      'rice', 'pasta', 'flour', 'sugar', 'broth', 'stock', 'soup', 'can of', 'canned', 'cereal', 'oats', 'honey',
      'syrup', 'baking powder', 'baking soda', 'nuts', 'raisin',
    ],
  ],
];

function inferGroceryCategory(name: string): GroceryCategory {
  const lower = name.toLowerCase();
  for (const [category, keywords] of CATEGORY_KEYWORDS) {
    if (keywords.some((keyword) => lower.includes(keyword))) {
      return category;
    }
  }
  return 'other';
}

/**
 * Splits a MyPlate ingredient line (e.g. `"1 can (10.75 ounces)
 * reduced-sodium cream of chicken soup"`) into this app's structured
 * `Ingredient` shape. Parenthetical descriptors (weights, "or cooking oil
 * of choice"-style notes) are dropped, same "no secondary unit
 * conversion field" precedent Phase 12 established for the hand-authored
 * corpus. A line with no recognizable leading quantity (rare — e.g. "Salt
 * and pepper to taste") keeps the full original text as `name` with
 * `quantity: 1, unit: 'item'` rather than being dropped or guessed at.
 */
export function parseIngredientLine(text: string): Ingredient {
  const withoutParens = text.replace(/\s*\([^)]*\)/g, '').trim();
  const { quantity, rest } = parseLeadingQuantity(withoutParens);

  if (rest === withoutParens && quantity === 1 && !/^\d/.test(withoutParens)) {
    // No leading quantity was found at all.
    const name = withoutParens.toLowerCase();
    return { name, quantity: 1, unit: 'item', category: inferGroceryCategory(name) };
  }

  const words = rest.split(/\s+/);
  const firstWord = (words[0] ?? '').toLowerCase().replace(/[.,]/g, '');
  const unit = UNIT_ALIASES[firstWord];
  const name = (unit ? words.slice(1).join(' ') : rest).trim().toLowerCase();

  return {
    name: name || rest.trim().toLowerCase(),
    quantity,
    unit: unit ?? 'whole',
    category: inferGroceryCategory(name || rest),
  };
}

// ---------------------------------------------------------------------
// Nutrition
// ---------------------------------------------------------------------

const NUTRIENT_PROFILE_FIELDS: NutrientKey[] = [
  'calories', 'sodiumMg', 'potassiumMg', 'phosphorusMg', 'saturatedFatG', 'transFatG', 'addedSugarG', 'fiberG',
  'proteinG', 'omega3G', 'carbsG', 'fatG', 'ironMg', 'vitaminDMcg', 'calciumMg', 'zincMg', 'biotinMcg',
  'vitaminAMcg', 'vitaminCMg', 'vitaminKMcg', 'vitaminB12Mcg', 'vitaminB6Mg', 'folateMcg', 'magnesiumMg',
  'riboflavinMg', 'niacinMg',
];

/**
 * Maps MyPlate's `nutrition[]` array onto every numeric `NutrientProfile`
 * field (everything except the 3 boolean ingredient flags, which
 * `inferBooleanIngredientFlags()` below computes separately — see
 * `mapMyPlateRecipeToRecipe()`, which merges both into the final
 * profile) via `MYPLATE_NUTRIENT_KEY_MAP`/`MYPLATE_OMEGA_3_KEYS`. Every
 * field not reported — either because MyPlate never reports it at all, or
 * because a specific recipe's own `nutrition[]` array happens to omit a
 * row for it — defaults to 0, same posture as `mapNutrients()`/the USDA
 * snapshot builder use for fields their own source doesn't cover.
 */
export function buildNutrientProfileFromMyPlate(nutrition: { key: string; amount: number }[]): Record<NutrientKey, number> {
  const profile = {} as Record<NutrientKey, number>;
  for (const field of NUTRIENT_PROFILE_FIELDS) {
    profile[field] = 0;
  }
  let omega3G = 0;
  for (const entry of nutrition) {
    if (MYPLATE_OMEGA_3_KEYS.includes(entry.key)) {
      omega3G += entry.amount;
      continue;
    }
    const field = MYPLATE_NUTRIENT_KEY_MAP[entry.key];
    if (field) {
      profile[field] = entry.amount;
    }
  }
  profile.omega3G = omega3G;
  return profile;
}

// ---------------------------------------------------------------------
// Meal type
// ---------------------------------------------------------------------

/**
 * MyPlate has no meal-type field at all. `recipeCategory` (from the
 * page's schema.org Recipe JSON-LD — observed values include "Main dish",
 * "Salad", "Soup", "Bread", among others not yet sampled) is the
 * strongest available signal, backstopped by a title-keyword check for
 * the categories that don't map cleanly. Approximate by construction —
 * see app/README.md "MyPlate ingestion notes" for the spot-check results
 * from the real ingestion run.
 */
export function inferMealType(recipeCategory: string | null, name: string): MealType {
  const lowerName = name.toLowerCase();
  const breakfastKeywords = ['pancake', 'waffle', 'oatmeal', 'omelet', 'breakfast', 'french toast', 'granola', 'muffin'];
  if (breakfastKeywords.some((keyword) => lowerName.includes(keyword))) {
    return 'breakfast';
  }

  const category = (recipeCategory ?? '').toLowerCase();
  if (category.includes('breakfast')) {
    return 'breakfast';
  }
  if (
    category.includes('snack') ||
    category.includes('appetizer') ||
    category.includes('dip') ||
    category.includes('beverage') ||
    category.includes('smoothie')
  ) {
    return 'snack';
  }
  if (category.includes('dessert')) {
    return 'snack';
  }
  if (category.includes('side') || category.includes('salad') || category.includes('soup')) {
    return 'lunch';
  }

  // "Main dish", "Bread", and anything unrecognized default to dinner —
  // the most common real-world slot for a main-protein-forward recipe.
  return 'dinner';
}

// ---------------------------------------------------------------------
// Dietary patterns / allergens
// ---------------------------------------------------------------------

const MEAT_KEYWORDS = ['chicken', 'turkey', 'beef', 'pork', 'bacon', 'sausage', 'ham', 'steak', 'lamb', 'ground meat'];
const FISH_KEYWORDS = ['salmon', 'tuna', 'shrimp', 'fish', 'cod', 'tilapia', 'crab', 'scallop', 'clam', 'anchovy', 'sardine'];
const ANIMAL_PRODUCT_KEYWORDS = [...MEAT_KEYWORDS, ...FISH_KEYWORDS, 'milk', 'cheese', 'yogurt', 'butter', 'cream', 'egg', 'honey'];
const GRAIN_OR_LEGUME_KEYWORDS = [
  'flour', 'bread', 'rice', 'pasta', 'oats', 'tortilla', 'cornstarch', 'beans', 'lentil', 'chickpea', 'peanut',
];
const DAIRY_KEYWORDS = ['milk', 'cheese', 'yogurt', 'butter', 'cream', 'sour cream'];

/** Big-9+lactose/gluten allergen keyword lists — same style/posture as
 * `backend/src/services/ingredientFlags.ts`'s dye/preservative/alcohol
 * matching: not exhaustive, easy to extend as gaps are found. Per the
 * owner-confirmed decision for this ingestion, these are trusted for
 * `mealSuggestionFilter.ts`'s hard excludes at the same level as the
 * hand-authored recipes — the accepted tradeoff is the same category of
 * risk `ingredientFlags.ts` already accepts (a missed keyword lets a real
 * allergen through undetected). */
const ALLERGEN_KEYWORDS: Record<AllergenId, string[]> = {
  milk: DAIRY_KEYWORDS,
  lactose_intolerance: DAIRY_KEYWORDS,
  egg: ['egg'],
  fish: FISH_KEYWORDS.filter((k) => !['shrimp', 'crab', 'scallop', 'clam'].includes(k)),
  shellfish: ['shrimp', 'crab', 'scallop', 'clam', 'lobster', 'oyster', 'mussel'],
  tree_nuts: ['almond', 'walnut', 'pecan', 'cashew', 'pistachio', 'hazelnut', 'macadamia'],
  peanuts: ['peanut'],
  wheat: ['wheat', 'flour', 'bread', 'pasta', 'tortilla', 'cracker'],
  gluten_sensitivity: ['wheat', 'flour', 'bread', 'pasta', 'barley', 'rye'],
  soybeans: ['soy', 'tofu', 'edamame', 'soybean'],
  sesame: ['sesame', 'tahini'],
};

/**
 * `dietaryPatterns` lists every pattern the recipe is compatible with,
 * same convention the hand-authored corpus uses. Vegan/vegetarian/
 * pescatarian/flexitarian/omnivore are derived from an animal-product
 * inclusion ladder; keto/paleo are separate axes layered on top — keto
 * from the already-computed `carbsG` (a low-carb heuristic threshold),
 * paleo from a grain/legume/dairy exclusion check. `allergens` is a
 * keyword scan against `ALLERGEN_KEYWORDS`.
 */
export function inferDietaryPatternsAndAllergens(
  ingredients: Ingredient[],
  carbsG: number,
): { dietaryPatterns: DietaryPattern[]; allergens: AllergenId[] } {
  const names = ingredients.map((i) => i.name.toLowerCase());
  const joined = names.join(' | ');

  const hasMeat = MEAT_KEYWORDS.some((k) => joined.includes(k));
  const hasFish = FISH_KEYWORDS.some((k) => joined.includes(k));
  const hasAnyAnimalProduct = ANIMAL_PRODUCT_KEYWORDS.some((k) => joined.includes(k));

  const dietaryPatterns: DietaryPattern[] = ['omnivore', 'flexitarian'];
  if (!hasMeat) {
    dietaryPatterns.push('pescatarian');
  }
  if (!hasMeat && !hasFish) {
    dietaryPatterns.push('vegetarian');
  }
  if (!hasAnyAnimalProduct) {
    dietaryPatterns.push('vegan');
  }
  if (carbsG > 0 && carbsG <= 20) {
    dietaryPatterns.push('keto');
  }
  if (!GRAIN_OR_LEGUME_KEYWORDS.some((k) => joined.includes(k)) && !DAIRY_KEYWORDS.some((k) => joined.includes(k))) {
    dietaryPatterns.push('paleo');
  }

  const allergens = (Object.keys(ALLERGEN_KEYWORDS) as AllergenId[]).filter((allergen) =>
    ALLERGEN_KEYWORDS[allergen].some((keyword) => joined.includes(keyword)),
  );

  return { dietaryPatterns, allergens };
}

// ---------------------------------------------------------------------
// Time band / equipment — soft context only (mealSuggestionFilter.ts
// never hard-excludes on these), so a rougher heuristic is an acceptable
// tradeoff here.
// ---------------------------------------------------------------------

const EQUIPMENT_KEYWORDS: [EquipmentId, string[]][] = [
  ['oven', ['oven', 'bake', 'roast', 'broil']],
  ['stovetop', ['skillet', 'stovetop', 'saut', 'simmer', 'boil', 'pan', 'pot']],
  ['slow_cooker', ['slow cooker', 'crockpot', 'crock pot']],
  ['pressure_cooker', ['instant pot', 'pressure cooker']],
  ['air_fryer', ['air fryer']],
  ['microwave', ['microwave']],
];

export function inferTimeBandAndEquipment(
  instructions: string[],
): { timeBand: CookingTimePreference; equipment: EquipmentId[] } {
  const text = instructions.join(' ').toLowerCase();
  const equipment = EQUIPMENT_KEYWORDS.filter(([, keywords]) => keywords.some((k) => text.includes(k))).map(
    ([id]) => id,
  );
  if (equipment.length === 0) {
    equipment.push('no_cook');
  }

  const stepCount = instructions.length;
  let timeBand: CookingTimePreference;
  if (stepCount <= 4) {
    timeBand = 'under_15';
  } else if (stepCount <= 7) {
    timeBand = '15_to_30';
  } else if (stepCount <= 10) {
    timeBand = '30_to_60';
  } else {
    timeBand = 'over_60';
  }

  return { timeBand, equipment };
}

// ---------------------------------------------------------------------
// Dye/preservative/alcohol flags — same keyword-heuristic approach and
// same keyword lists as backend/src/services/ingredientFlags.ts (ported
// rather than cross-imported, since app/ and backend/ are separate
// workspaces with no existing cross-package dependency). The
// hand-authored seed corpus hardcodes all three `false` (whole-food home
// recipes); MyPlate's ingredient text needs the same real inference USDA
// Branded Foods data gets on the backend.
// ---------------------------------------------------------------------

const ARTIFICIAL_DYE_KEYWORDS = [
  'fd&c', 'fd & c', 'red 40', 'red #40', 'red no. 40', 'yellow 5', 'yellow #5', 'yellow no. 5', 'yellow 6',
  'yellow #6', 'yellow no. 6', 'blue 1', 'blue #1', 'blue no. 1', 'blue 2', 'blue #2', 'blue no. 2', 'green 3',
  'citrus red', 'artificial color', 'artificial colour', 'artificial coloring', 'artificial colouring',
];
const ARTIFICIAL_PRESERVATIVE_KEYWORDS = [
  'bha', 'bht', 'tbhq', 'sodium benzoate', 'potassium benzoate', 'sodium nitrite', 'sodium nitrate',
  'potassium sorbate', 'sodium metabisulfite', 'potassium metabisulfite', 'sulfite', 'sulphite', 'sulfur dioxide',
  'propyl gallate', 'calcium propionate', 'edta',
];
const ALCOHOL_KEYWORDS = [
  'alcohol', 'ethanol', 'wine', 'beer', 'rum', 'whiskey', 'whisky', 'bourbon', 'brandy', 'liqueur', 'vodka',
  'champagne',
];

function matchesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

export function inferBooleanIngredientFlags(ingredientTexts: string[]): Pick<
  NutrientProfile,
  'containsArtificialDyes' | 'containsArtificialPreservatives' | 'containsAlcohol'
> {
  const joined = ingredientTexts.join(' | ').toLowerCase();
  return {
    containsArtificialDyes: matchesAny(joined, ARTIFICIAL_DYE_KEYWORDS),
    containsArtificialPreservatives: matchesAny(joined, ARTIFICIAL_PRESERVATIVE_KEYWORDS),
    containsAlcohol: matchesAny(joined, ALCOHOL_KEYWORDS),
  };
}

// ---------------------------------------------------------------------
// Top-level mapping
// ---------------------------------------------------------------------

export function mapMyPlateRecipeToRecipe(scraped: MyPlateScrapedRecipe): Recipe {
  const ingredients = scraped.ingredients.map((i) => parseIngredientLine(i.text));
  const nutrientProfile = buildNutrientProfileFromMyPlate(scraped.nutrition);
  const flags = inferBooleanIngredientFlags(scraped.ingredients.map((i) => i.text));
  const profile: NutrientProfile = { ...nutrientProfile, ...flags };
  const mealType = inferMealType(scraped.recipeCategory, scraped.name);
  const { dietaryPatterns, allergens } = inferDietaryPatternsAndAllergens(ingredients, profile.carbsG);
  const { timeBand, equipment } = inferTimeBandAndEquipment(scraped.instructions);

  const servingsMatch = scraped.yieldText.match(/\d+/);
  const servings = servingsMatch ? Number(servingsMatch[0]) : 1;

  return {
    id: scraped.slug,
    name: scraped.name,
    mealType,
    description: scraped.description,
    servings,
    ingredients,
    instructions: scraped.instructions,
    profile,
    dietaryPatterns,
    allergens,
    timeBand,
    equipment,
  };
}
