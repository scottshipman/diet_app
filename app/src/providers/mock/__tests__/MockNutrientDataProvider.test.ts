import { MockNutrientDataProvider } from '../MockNutrientDataProvider';
import { MOCK_FOODS } from '../foods';
import { evaluateNutrientProfile } from '../../../engine/evaluator';

describe('MockNutrientDataProvider', () => {
  it('covers at least 10 representative foods, per the Phase 3 acceptance criterion', () => {
    expect(MOCK_FOODS.length).toBeGreaterThanOrEqual(10);
  });

  it('returns every food when searched with an empty query', async () => {
    const provider = new MockNutrientDataProvider();
    const results = await provider.searchFoods('');
    expect(results).toHaveLength(MOCK_FOODS.length);
  });

  it('searches case-insensitively by substring', async () => {
    const provider = new MockNutrientDataProvider();
    const results = await provider.searchFoods('SALMON');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('baked-salmon');
  });

  it('returns null for an unknown food id', async () => {
    const provider = new MockNutrientDataProvider();
    const result = await provider.getNutrientProfile('not-a-real-food');
    expect(result).toBeNull();
  });

  it('returns the full nutrient profile for a known food id', async () => {
    const provider = new MockNutrientDataProvider();
    const result = await provider.getNutrientProfile('grilled-chicken-breast');
    expect(result).not.toBeNull();
    expect(result?.profile.proteinG).toBe(31);
  });

  it('every canned food has a well-formed NutrientProfile (no missing fields)', async () => {
    const provider = new MockNutrientDataProvider();
    const all = await provider.searchFoods('');
    for (const summary of all) {
      const food = await provider.getNutrientProfile(summary.id);
      expect(food).not.toBeNull();
      const profile = food!.profile;
      expect(typeof profile.calories).toBe('number');
      expect(typeof profile.sodiumMg).toBe('number');
      expect(typeof profile.containsAlcohol).toBe('boolean');
      expect(Number.isNaN(profile.calories)).toBe(false);
    }
  });

  it('interoperates with the evaluator: a sodium-dense canned food conflicts with CKD', async () => {
    const provider = new MockNutrientDataProvider();
    const food = await provider.getNutrientProfile('canned-chicken-noodle-soup');
    expect(food).not.toBeNull();

    const result = evaluateNutrientProfile(food!.profile, ['ckd']);
    expect(result.perCondition[0].status).toBe('conflict');
  });

  it('interoperates with the evaluator: salmon fits ADHD via its omega-3 floor', async () => {
    const provider = new MockNutrientDataProvider();
    const food = await provider.getNutrientProfile('baked-salmon');
    expect(food).not.toBeNull();

    const result = evaluateNutrientProfile(food!.profile, ['adhd']);
    const omega3Rule = result.perCondition[0].ruleEvaluations.find((r) => r.ruleId === 'adhd_omega3_floor');
    expect(omega3Rule?.status).toBe('fits');
  });
});
