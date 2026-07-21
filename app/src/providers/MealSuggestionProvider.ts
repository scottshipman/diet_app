import type { GroundedFact } from './ExplanationProvider';
import type { CookingTimePreference, EquipmentId } from '../content/foodPreferenceOptions';
import type { MealType } from './RecipeProvider';

/**
 * A single pre-filtered candidate handed to the LLM — never a full
 * `Recipe` (no ingredients/instructions sent, same "backend never sees
 * more than it needs" posture as Phase 7's `GroundedFact[]`). `facts`
 * reuses `buildConditionFacts`'s output directly, so the LLM narrates from
 * exactly the same grounded strings Recipe Detail/Tracker already do.
 */
export interface SuggestionCandidate {
  id: string;
  name: string;
  mealType: MealType;
  description: string;
  facts: GroundedFact[];
  timeBand: CookingTimePreference;
  equipment: EquipmentId[];
}

export interface MealSuggestionRequest {
  query: string;
  candidates: SuggestionCandidate[];
}

export interface MealSuggestionPick {
  recipeId: string;
  reason: string;
}

/**
 * Phase 8 — selects and narrates from an already deterministically
 * pre-filtered candidate list (`engine/mealSuggestionFilter.ts`), never a
 * freely generated dish. See `real/RealMealSuggestionProvider.ts` for the
 * runtime grounding check that enforces this on every response.
 */
export interface MealSuggestionProvider {
  suggest(request: MealSuggestionRequest): Promise<MealSuggestionPick[]>;
}
