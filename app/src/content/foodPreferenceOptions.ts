/**
 * Static option lists for the food-preferences onboarding step. Unlike
 * condition-rules.json/symptom-library.json, this isn't clinical content
 * needing an RD-review/versioning story — it's a plain reference list, so
 * it's a TS const, not bundled JSON.
 *
 * The design guide (§1.1, step 4) only specifies this much: "dietary
 * pattern (omnivore/vegetarian/vegan/pescatarian/etc.), allergies/
 * intolerances, disliked ingredients (free-form tag input), cooking
 * time/equipment preferences (reuses the same filter concept as MyPlate
 * Kitchen's cooking-equipment filters, per the earlier data-source
 * research)." That "earlier data-source research" isn't in this repo, and
 * neither the design guide nor the PRD enumerates concrete option lists
 * beyond dietary pattern's four named examples. See app/README.md "Food
 * preferences notes" for the sourcing behind each list below (owner
 * confirmed via clarifying questions, not assumed).
 */

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

export type DietaryPattern =
  | 'omnivore'
  | 'vegetarian'
  | 'vegan'
  | 'pescatarian'
  | 'flexitarian'
  | 'keto'
  | 'paleo';

export const DIETARY_PATTERN_OPTIONS: SelectOption<DietaryPattern>[] = [
  { value: 'omnivore', label: 'Omnivore' },
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'pescatarian', label: 'Pescatarian' },
  { value: 'flexitarian', label: 'Flexitarian' },
  { value: 'keto', label: 'Keto' },
  { value: 'paleo', label: 'Paleo' },
];

/** FDA/FASTER Act "Big 9" major food allergens, plus two common
 * non-allergen intolerances the design guide's "allergies/intolerances"
 * wording explicitly covers. */
export type AllergenId =
  | 'milk'
  | 'egg'
  | 'fish'
  | 'shellfish'
  | 'tree_nuts'
  | 'peanuts'
  | 'wheat'
  | 'soybeans'
  | 'sesame'
  | 'lactose_intolerance'
  | 'gluten_sensitivity';

export const ALLERGY_OPTIONS: SelectOption<AllergenId>[] = [
  { value: 'milk', label: 'Milk' },
  { value: 'egg', label: 'Egg' },
  { value: 'fish', label: 'Fish' },
  { value: 'shellfish', label: 'Shellfish' },
  { value: 'tree_nuts', label: 'Tree nuts' },
  { value: 'peanuts', label: 'Peanuts' },
  { value: 'wheat', label: 'Wheat' },
  { value: 'soybeans', label: 'Soybeans' },
  { value: 'sesame', label: 'Sesame' },
  { value: 'lactose_intolerance', label: 'Lactose intolerance' },
  { value: 'gluten_sensitivity', label: 'Gluten sensitivity' },
];

export type CookingTimePreference = 'under_15' | '15_to_30' | '30_to_60' | 'over_60';

export const COOKING_TIME_OPTIONS: SelectOption<CookingTimePreference>[] = [
  { value: 'under_15', label: 'Under 15 min' },
  { value: '15_to_30', label: '15–30 min' },
  { value: '30_to_60', label: '30–60 min' },
  { value: 'over_60', label: '60+ min' },
];

export type EquipmentId =
  | 'stovetop'
  | 'oven'
  | 'slow_cooker'
  | 'pressure_cooker'
  | 'air_fryer'
  | 'microwave'
  | 'no_cook';

export const EQUIPMENT_OPTIONS: SelectOption<EquipmentId>[] = [
  { value: 'stovetop', label: 'Stovetop' },
  { value: 'oven', label: 'Oven' },
  { value: 'slow_cooker', label: 'Slow cooker' },
  { value: 'pressure_cooker', label: 'Instant Pot / pressure cooker' },
  { value: 'air_fryer', label: 'Air fryer' },
  { value: 'microwave', label: 'Microwave' },
  { value: 'no_cook', label: 'No-cook / blender only' },
];
