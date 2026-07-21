import { conditionRules as defaultConditionRules } from '../content';
import type { FoodPreferencesData } from '../data/foodPreferences';
import type { Recipe } from '../providers/RecipeProvider';
import { evaluateNutrientProfile } from './evaluator';
import type { ConditionId, ConditionRule } from './types';

/**
 * Phase 8's deterministic pre-filter — runs before any Bedrock call, per
 * the phase AC ("condition-fit pre-filtering happens before the LLM call,
 * not after"). Two different filter strengths, deliberately:
 *
 *  - **Hard excludes** (never sent to the model as a candidate at all):
 *    a "conflict" status against any active condition, a food preference
 *    allergen the recipe contains, a dietary-pattern mismatch, or a
 *    disliked-ingredient substring match. These are safety/explicit-choice
 *    signals — the same "never silently guess/override" posture as every
 *    other safety-relevant filter in this codebase (Phase 3's
 *    `requires_data` rules, Phase 5's evaluable-only manual entry).
 *  - **Not filtered here at all:** `cookingTimePreference`/`equipment`.
 *    These are soft convenience preferences, not safety or explicit
 *    dietary exclusions — hard-filtering on them too, against a fixed
 *    15-recipe corpus, would risk an empty candidate set for a
 *    reasonably common combination of preferences. They're passed to the
 *    LLM as context instead (see `buildSuggestionCandidate` at the call
 *    site) so it can weigh them when picking/narrating.
 *
 * "Conflict" specifically (not "caution") is the exclusion bar: a caution
 * recipe is still safe to suggest with an honest caveat, which is exactly
 * what the LLM's narration is for.
 */
export function filterCandidateRecipes(
  recipes: Recipe[],
  activeConditionIds: ConditionId[],
  preferences: FoodPreferencesData | null,
  rules: ConditionRule[] = defaultConditionRules,
): Recipe[] {
  return recipes.filter((recipe) => {
    if (activeConditionIds.length > 0) {
      const evaluation = evaluateNutrientProfile(recipe.profile, activeConditionIds, rules);
      if (evaluation.hasConflict) {
        return false;
      }
    }

    if (!preferences) {
      return true;
    }

    if (preferences.dietaryPattern && !recipe.dietaryPatterns.includes(preferences.dietaryPattern)) {
      return false;
    }

    if (preferences.allergies.some((allergen) => recipe.allergens.includes(allergen))) {
      return false;
    }

    if (
      preferences.dislikedIngredients.some((disliked) => {
        const needle = disliked.trim().toLowerCase();
        return needle.length > 0 && recipe.ingredients.some((ingredient) => ingredient.toLowerCase().includes(needle));
      })
    ) {
      return false;
    }

    return true;
  });
}
