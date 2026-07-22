import { SeedRecipeProvider } from '../SeedRecipeProvider';
import { SEED_RECIPES } from '../recipes';
import { evaluateNutrientProfile } from '../../../engine/evaluator';
import type { ConditionId } from '../../../engine/types';

describe('SeedRecipeProvider', () => {
  it('has between 10 and 20 seed recipes, per the Phase 4 acceptance criterion', () => {
    expect(SEED_RECIPES.length).toBeGreaterThanOrEqual(10);
    expect(SEED_RECIPES.length).toBeLessThanOrEqual(20);
  });

  it('returns every recipe when searched with an empty query', async () => {
    const provider = new SeedRecipeProvider();
    const results = await provider.searchRecipes('');
    expect(results).toHaveLength(SEED_RECIPES.length);
  });

  it('searches case-insensitively by substring', async () => {
    const provider = new SeedRecipeProvider();
    const results = await provider.searchRecipes('salmon');
    expect(results.map((r) => r.id)).toContain('grilled-salmon-quinoa-bowl');
  });

  it('matches on an ingredient name not present in the recipe name or description', async () => {
    const provider = new SeedRecipeProvider();
    // "Grilled Salmon & Quinoa Bowl" / "Grilled salmon over quinoa with
    // steamed broccoli and lemon." — "olive oil" only appears as an
    // ingredient line.
    const results = await provider.searchRecipes('olive oil');
    expect(results.map((r) => r.id)).toContain('grilled-salmon-quinoa-bowl');
  });

  it('matches on a description word not present in the recipe name or any ingredient', async () => {
    const provider = new SeedRecipeProvider();
    // "Whole Wheat Pasta with Marinara" — "jarred" only appears in the
    // description ("a jarred marinara sauce"), not the name or the
    // "marinara sauce" ingredient line.
    const results = await provider.searchRecipes('jarred');
    expect(results.map((r) => r.id)).toContain('whole-wheat-pasta-marinara');
  });

  it('returns null for an unknown recipe id', async () => {
    const provider = new SeedRecipeProvider();
    expect(await provider.getRecipe('not-a-real-recipe')).toBeNull();
  });

  it('every seed recipe has a full nutrient profile, ingredients, and instructions', async () => {
    const provider = new SeedRecipeProvider();
    const all = await provider.searchRecipes('');
    for (const summary of all) {
      const recipe = await provider.getRecipe(summary.id);
      expect(recipe).not.toBeNull();
      expect(recipe!.ingredients.length).toBeGreaterThan(0);
      expect(recipe!.instructions.length).toBeGreaterThan(0);
      expect(typeof recipe!.profile.calories).toBe('number');
      expect(Number.isNaN(recipe!.profile.calories)).toBe(false);
    }
  });

  it('interoperates with the evaluator: the miso ramen bowl conflicts CKD but fits diabetes (PRD Story 2 example)', async () => {
    const provider = new SeedRecipeProvider();
    const recipe = await provider.getRecipe('homestyle-miso-ramen-bowl');
    expect(recipe).not.toBeNull();

    const result = evaluateNutrientProfile(recipe!.profile, ['type2_diabetes', 'ckd']);
    const diabetes = result.perCondition.find((c) => c.conditionId === 'type2_diabetes');
    const ckd = result.perCondition.find((c) => c.conditionId === 'ckd');

    expect(diabetes?.status).toBe('fits');
    expect(ckd?.status).toBe('conflict');
    expect(result.hasConflict).toBe(true);
  });

  it('interoperates with the evaluator: the cinnamon roll bake conflicts diabetes but fits CKD (reverse pairing)', async () => {
    const provider = new SeedRecipeProvider();
    const recipe = await provider.getRecipe('cinnamon-roll-french-toast-bake');
    expect(recipe).not.toBeNull();

    const result = evaluateNutrientProfile(recipe!.profile, ['type2_diabetes', 'ckd']);
    const diabetes = result.perCondition.find((c) => c.conditionId === 'type2_diabetes');
    const ckd = result.perCondition.find((c) => c.conditionId === 'ckd');

    expect(diabetes?.status).toBe('conflict');
    expect(ckd?.status).toBe('fits');
  });

  it('interoperates with the evaluator: the clean salmon bowl fits every MVP condition', async () => {
    const provider = new SeedRecipeProvider();
    const recipe = await provider.getRecipe('grilled-salmon-quinoa-bowl');
    expect(recipe).not.toBeNull();

    const allConditionIds: ConditionId[] = [
      'hypertension',
      'hyperlipidemia',
      'type2_diabetes',
      'obesity_weight_management',
      'ckd',
      'nafld',
      'adhd',
    ];
    const result = evaluateNutrientProfile(recipe!.profile, allConditionIds);

    expect(result.hasConflict).toBe(false);
    expect(result.hasCaution).toBe(false);
    expect(result.perCondition.every((c) => c.status === 'fits')).toBe(true);
  });
});
