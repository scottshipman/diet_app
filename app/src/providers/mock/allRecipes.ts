import { SEED_RECIPES } from './recipes';
import { INGESTED_RECIPES } from './ingestedRecipes';

/**
 * The app's live recipe corpus: the 15 hand-authored, fully-verified
 * recipes (SEED_RECIPES — kept first so they win any id collision, though
 * none are expected) plus the ~1,072 MyPlate Kitchen recipes ingested via
 * app/scripts/ingestMyPlateRecipes.ts. Concatenated, not replaced — the
 * hand-authored set stays in the live app because it deliberately
 * exercises the condition-fit evaluator's fit/caution/conflict
 * boundaries with fully-verified data, which the ingested corpus doesn't
 * (its dietaryPatterns/allergens/mealType are heuristically inferred —
 * see app/README.md "MyPlate ingestion notes").
 *
 * Test files that need the small, fully-controlled fixture set should
 * keep importing SEED_RECIPES / constructing `new SeedRecipeProvider()`
 * with no args directly — this file is for the app's real screens only.
 */
export const ALL_RECIPES = [...SEED_RECIPES, ...INGESTED_RECIPES];
