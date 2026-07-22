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
  /** Phase 11 — the Planner's per-slot sheet hard-filters to the slot's
   * own meal type before candidates ever reach the LLM (a breakfast slot
   * should never suggest a dinner recipe). `undefined` (Cookbook's
   * free-text "ask for a suggestion", which isn't tied to a slot) keeps
   * the original Phase 8 behavior of no meal-type filtering at all. */
  mealType?: Recipe['mealType'],
): Recipe[] {
  return recipes.filter((recipe) => {
    if (mealType && recipe.mealType !== mealType) {
      return false;
    }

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
        return (
          needle.length > 0 && recipe.ingredients.some((ingredient) => ingredient.name.toLowerCase().includes(needle))
        );
      })
    ) {
      return false;
    }

    return true;
  });
}

/**
 * Phase 11 — the design guide's §1.4 "you've saved this before" signal: a
 * favorited candidate is sorted ahead of a non-favorited one before the
 * (already condition/preference-filtered) candidate list reaches the LLM,
 * so it's more likely to be picked/narrated without ever excluding a
 * non-favorited candidate from consideration. A sort-priority boost only
 * — stable otherwise (favorited-vs-favorited and non-favorited-vs-
 * non-favorited keep their original relative order) — no ranking model,
 * per the design guide's own "no ML required for MVP" line.
 */
export function rankFavoritesFirst(recipes: Recipe[], favoriteRecipeIds: ReadonlySet<string>): Recipe[] {
  return [...recipes].sort((a, b) => {
    const aFav = favoriteRecipeIds.has(a.id) ? 0 : 1;
    const bFav = favoriteRecipeIds.has(b.id) ? 0 : 1;
    return aFav - bFav;
  });
}

/**
 * How many candidates a single `/suggest` request sends to Bedrock.
 * Chosen to match this pipeline's original — and only ever verified —
 * scale: the fixed 15-recipe seed corpus `filterCandidateRecipes`'s own
 * doc comment still references. See `shortlistCandidatesByQuery`'s doc
 * comment for why this cap exists at all now.
 */
export const MAX_SUGGESTION_CANDIDATES = 20;

/** Words shorter than this are almost always filler ("a", "for", "my",
 * "not") rather than real search signal — filtered out instead of
 * maintaining a stopword list, same tradeoff made elsewhere in this app
 * (none, so far — this is the first free-text query match in the engine
 * layer; `SeedRecipeProvider.searchRecipes` matches Browse Recipes'
 * short, keyword-style queries directly, no length filter needed there). */
const MIN_KEYWORD_LENGTH = 4;

function extractKeywords(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= MIN_KEYWORD_LENGTH);
}

function matchesAnyKeyword(recipe: Recipe, keywords: string[]): boolean {
  const haystacks = [recipe.name, recipe.description, ...recipe.ingredients.map((i) => i.name)].map((s) =>
    s.toLowerCase(),
  );
  return keywords.some((keyword) => haystacks.some((haystack) => haystack.includes(keyword)));
}

/**
 * Narrows `recipes` toward `query` before it ever reaches Bedrock —
 * necessary as of 2026-07-22, not just a nice-to-have. This pipeline
 * (both this function's callers, `MealSuggestionChatScreen` and
 * `PlannerSuggestionSheetScreen`) was built and tested against a fixed
 * 15-recipe seed corpus, where "send every surviving candidate to the
 * LLM and let it read the query" was safe. Once the MyPlate ingestion
 * grew the corpus to ~1,087 recipes, a typical real request (no active
 * conditions, no strict food preferences — the majority of the corpus
 * survives `filterCandidateRecipes` unchanged) sent the *entire* corpus
 * as candidates — confirmed live in production CloudWatch logs to blow
 * through Bedrock Guardrails' on-demand throughput quota ("Too many
 * requests sent to ApplyGuardrail: ... text units per second limit
 * exceeded"), silently falling back to an unranked, query-blind
 * candidate dump on every request, regardless of what was typed.
 *
 * Keyword-matched recipes (see `extractKeywords`/`matchesAnyKeyword`,
 * same substring-match technique `SeedRecipeProvider.searchRecipes`
 * already uses for Browse Recipes) sort first. If fewer than `limit`
 * match — a vague query, or the per-slot sheet's synthesized "Suggest
 * something for breakfast." query, which isn't meant to keyword-match
 * anything — pads with the remaining recipes in their existing order.
 * Callers already run `rankFavoritesFirst` before this, so that padding
 * is favorites-first too. Always non-empty and bounded whenever the
 * input is, and now query-relevant even on the fallback path (the caller
 * builds its fallback content from this function's output, not the
 * unfiltered candidate list).
 */
export function shortlistCandidatesByQuery(recipes: Recipe[], query: string, limit: number): Recipe[] {
  const keywords = extractKeywords(query);
  if (keywords.length === 0) {
    return recipes.slice(0, limit);
  }

  const matched: Recipe[] = [];
  const unmatched: Recipe[] = [];
  for (const recipe of recipes) {
    if (matchesAnyKeyword(recipe, keywords)) {
      matched.push(recipe);
    } else {
      unmatched.push(recipe);
    }
  }
  return [...matched, ...unmatched].slice(0, limit);
}
